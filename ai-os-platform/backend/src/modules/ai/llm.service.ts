/**
 * LLM Service
 * 
 * Unified interface for language model interactions.
 * Supports OpenAI GPT models with fallback and retry logic.
 */

import OpenAI from 'openai';
import { config } from '@config/index';
import { logger } from '@shared/logger';
import { cache } from '@shared/cache/redis';
import { withRetry, AIServiceError, CircuitBreaker } from '@shared/errors';
import type { LLMRequest, LLMResponse, LLMMessage, LLMFunction } from '@types/index';

// OpenAI client
const openai = new OpenAI({
  apiKey: config.openaiApiKey,
  organization: config.openaiOrgId,
  timeout: 60000,
  maxRetries: 2,
});

// Circuit breaker for AI service
const aiCircuitBreaker = new CircuitBreaker(5, 60000);

// Token usage tracking
interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

const monthlyUsage: TokenUsage = {
  promptTokens: 0,
  completionTokens: 0,
  totalTokens: 0,
};

// ============================================
// MAIN GENERATION FUNCTIONS
// ============================================

/**
 * Generate text response using LLM
 */
export const generateResponse = async (
  request: LLMRequest
): Promise<LLMResponse> => {
  return aiCircuitBreaker.execute(async () => {
    const startTime = Date.now();
    const model = request.model || config.openaiDefaultModel;

    // Check cache for identical requests (only for non-function calls)
    if (!request.functions && request.messages.length > 0) {
      const cacheKey = generateCacheKey(request);
      const cached = await cache.get<LLMResponse>(cacheKey);
      if (cached) {
        logger.debug('LLM cache hit');
        return { ...cached, latencyMs: 0 };
      }
    }

    try {
      const response = await withRetry(
        async () => {
          const completion = await openai.chat.completions.create({
            model,
            messages: request.messages.map(convertMessage),
            temperature: request.temperature ?? 0.7,
            max_tokens: request.maxTokens,
            functions: request.functions?.map(convertFunction),
            function_call: request.functions ? 'auto' : undefined,
            response_format: request.responseFormat === 'json'
              ? { type: 'json_object' }
              : undefined,
          });

          return completion;
        },
        {
          maxAttempts: 3,
          retryableErrors: ['rate_limit', 'timeout', 'ECONNRESET'],
        }
      );

      const latencyMs = Date.now() - startTime;
      const choice = response.choices[0];

      // Track usage
      if (response.usage) {
        trackUsage({
          promptTokens: response.usage.prompt_tokens,
          completionTokens: response.usage.completion_tokens,
          totalTokens: response.usage.total_tokens,
        });
      }

      const result: LLMResponse = {
        content: choice.message.content || '',
        usage: {
          promptTokens: response.usage?.prompt_tokens || 0,
          completionTokens: response.usage?.completion_tokens || 0,
          totalTokens: response.usage?.total_tokens || 0,
        },
        functionCall: choice.message.function_call
          ? {
              name: choice.message.function_call.name,
              arguments: JSON.parse(choice.message.function_call.arguments),
            }
          : undefined,
        model: response.model,
        latencyMs,
      };

      // Cache result (short TTL for non-deterministic responses)
      if (!request.functions) {
        const cacheKey = generateCacheKey(request);
        await cache.set(cacheKey, result, 300); // 5 minutes
      }

      logger.debug('LLM response generated', {
        model,
        latencyMs,
        tokens: result.usage.totalTokens,
      });

      return result;
    } catch (error) {
      logger.error('LLM generation failed', {
        error: error instanceof Error ? error.message : String(error),
        model,
      });

      throw new AIServiceError(
        'openai',
        error instanceof Error ? error.message : 'Unknown error'
      );
    }
  });
};

/**
 * Generate streaming response
 */
export const generateStreamingResponse = async function* (
  request: LLMRequest
): AsyncGenerator<string, void, unknown> {
  const model = request.model || config.openaiDefaultModel;

  try {
    const stream = await openai.chat.completions.create({
      model,
      messages: request.messages.map(convertMessage),
      temperature: request.temperature ?? 0.7,
      max_tokens: request.maxTokens,
      stream: true,
    });

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content;
      if (content) {
        yield content;
      }
    }
  } catch (error) {
    logger.error('LLM streaming failed', {
      error: error instanceof Error ? error.message : String(error),
    });
    throw new AIServiceError(
      'openai',
      error instanceof Error ? error.message : 'Streaming error'
    );
  }
};

/**
 * Generate embeddings for text
 */
export const generateEmbeddings = async (
  texts: string[],
  model: string = config.openaiEmbeddingModel
): Promise<number[][]> => {
  return aiCircuitBreaker.execute(async () => {
    try {
      const response = await withRetry(
        async () => {
          const result = await openai.embeddings.create({
            model,
            input: texts,
            encoding_format: 'float',
          });
          return result;
        },
        {
          maxAttempts: 3,
          retryableErrors: ['rate_limit', 'timeout'],
        }
      );

      // Track usage
      if (response.usage) {
        trackUsage({
          promptTokens: response.usage.prompt_tokens,
          completionTokens: 0,
          totalTokens: response.usage.total_tokens,
        });
      }

      logger.debug('Embeddings generated', {
        count: texts.length,
        model,
        dimensions: response.data[0]?.embedding.length,
      });

      return response.data.map((d) => d.embedding);
    } catch (error) {
      logger.error('Embedding generation failed', {
        error: error instanceof Error ? error.message : String(error),
        model,
      });

      throw new AIServiceError(
        'openai',
        error instanceof Error ? error.message : 'Embedding error'
      );
    }
  });
};

/**
 * Generate single embedding
 */
export const generateEmbedding = async (
  text: string,
  model?: string
): Promise<number[]> => {
  const embeddings = await generateEmbeddings([text], model);
  return embeddings[0];
};

// ============================================
// SPECIALIZED GENERATION FUNCTIONS
// ============================================

/**
 * Summarize text
 */
export const summarizeText = async (
  text: string,
  options?: {
    maxLength?: number;
    style?: 'concise' | 'detailed' | 'bullet_points';
    language?: string;
  }
): Promise<string> => {
  const style = options?.style || 'concise';
  const maxLength = options?.maxLength || 200;

  const stylePrompts: Record<string, string> = {
    concise: `Summarize the following text in ${maxLength} characters or less. Be brief and capture only the key points:`,
    detailed: `Provide a detailed summary of the following text, covering all main points and key details:`,
    bullet_points: `Summarize the following text as 3-5 bullet points highlighting the most important information:`,
  };

  const response = await generateResponse({
    messages: [
      {
        role: 'system',
        content: 'You are a professional summarizer. Create clear, accurate summaries.',
      },
      {
        role: 'user',
        content: `${stylePrompts[style]}\n\n${text}`,
      },
    ],
    temperature: 0.3,
    maxTokens: maxLength,
  });

  return response.content.trim();
};

/**
 * Generate email reply
 */
export const generateEmailReply = async (
  emailContent: string,
  options?: {
    tone?: 'professional' | 'friendly' | 'formal';
    context?: string;
    action?: string;
  }
): Promise<string> => {
  const tone = options?.tone || 'professional';
  
  const toneInstructions: Record<string, string> = {
    professional: 'Use a professional, business-appropriate tone.',
    friendly: 'Use a warm, friendly, and approachable tone.',
    formal: 'Use a formal, respectful tone suitable for official correspondence.',
  };

  const contextPrompt = options?.context
    ? `\n\nAdditional context: ${options.context}`
    : '';

  const actionPrompt = options?.action
    ? `\n\nThe reply should: ${options.action}`
    : '';

  const response = await generateResponse({
    messages: [
      {
        role: 'system',
        content: `You are an expert email assistant. ${toneInstructions[tone]} Generate a complete, ready-to-send email reply.`,
      },
      {
        role: 'user',
        content: `Please draft a reply to this email:\n\n${emailContent}${contextPrompt}${actionPrompt}`,
      },
    ],
    temperature: 0.7,
    maxTokens: 1000,
  });

  return response.content.trim();
};

/**
 * Extract entities from text
 */
export const extractEntities = async <T extends Record<string, string>>(
  text: string,
  entityTypes: T
): Promise<Partial<Record<keyof T, string>>> => {
  const response = await generateResponse({
    messages: [
      {
        role: 'system',
        content: 'Extract the specified entities from the text. Return as JSON.',
      },
      {
        role: 'user',
        content: `Extract these entities from the text:\n${Object.entries(entityTypes)
          .map(([key, desc]) => `- ${key}: ${desc}`)
          .join('\n')}\n\nText: ${text}`,
      },
    ],
    temperature: 0.1,
    responseFormat: 'json',
  });

  try {
    return JSON.parse(response.content);
  } catch {
    return {} as Partial<Record<keyof T, string>>;
  }
};

/**
 * Classify text into categories
 */
export const classifyText = async (
  text: string,
  categories: string[]
): Promise<{ category: string; confidence: number }> => {
  const response = await generateResponse({
    messages: [
      {
        role: 'system',
        content: 'Classify the text into one of the provided categories. Return JSON with category and confidence (0-1).',
      },
      {
        role: 'user',
        content: `Categories: ${categories.join(', ')}\n\nText: ${text}`,
      },
    ],
    temperature: 0.1,
    responseFormat: 'json',
  });

  try {
    const result = JSON.parse(response.content);
    return {
      category: result.category || categories[0],
      confidence: Math.min(Math.max(result.confidence || 0.5, 0), 1),
    };
  } catch {
    return { category: categories[0], confidence: 0.5 };
  }
};

// ============================================
// HELPER FUNCTIONS
// ============================================

/**
 * Convert internal message format to OpenAI format
 */
const convertMessage = (
  msg: LLMMessage
): OpenAI.Chat.ChatCompletionMessageParam => {
  if (msg.role === 'function') {
    return {
      role: 'function',
      name: msg.name || 'function',
      content: msg.content,
    };
  }

  return {
    role: msg.role,
    content: msg.content,
  };
};

/**
 * Convert internal function format to OpenAI format
 */
const convertFunction = (
  fn: LLMFunction
): OpenAI.Chat.ChatCompletionTool => {
  return {
    type: 'function',
    function: {
      name: fn.name,
      description: fn.description,
      parameters: fn.parameters as OpenAI.FunctionParameters,
    },
  };
};

/**
 * Generate cache key for request
 */
const generateCacheKey = (request: LLMRequest): string => {
  const keyData = {
    model: request.model,
    messages: request.messages,
    temperature: request.temperature,
    maxTokens: request.maxTokens,
  };
  return `llm:${JSON.stringify(keyData)}`;
};

/**
 * Track token usage
 */
const trackUsage = (usage: TokenUsage): void => {
  monthlyUsage.promptTokens += usage.promptTokens;
  monthlyUsage.completionTokens += usage.completionTokens;
  monthlyUsage.totalTokens += usage.totalTokens;

  // Log usage periodically
  if (monthlyUsage.totalTokens % 10000 < 100) {
    logger.info('Token usage update', monthlyUsage);
  }
};

/**
 * Get current usage statistics
 */
export const getUsageStats = (): TokenUsage => {
  return { ...monthlyUsage };
};

/**
 * Reset usage statistics
 */
export const resetUsageStats = (): void => {
  monthlyUsage.promptTokens = 0;
  monthlyUsage.completionTokens = 0;
  monthlyUsage.totalTokens = 0;
};

/**
 * Estimate token count (rough approximation)
 */
export const estimateTokens = (text: string): number => {
  // Rough estimate: 1 token ≈ 4 characters for English
  return Math.ceil(text.length / 4);
};
