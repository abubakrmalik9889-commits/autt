/**
 * Intent Recognition Service
 * 
 * Uses LLM to classify user intents from natural language messages.
 * Supports multi-turn conversations and context-aware intent detection.
 */

import { logger } from '@shared/logger';
import { cache } from '@shared/cache/redis';
import { generateResponse } from './llm.service';
import { AIServiceError } from '@shared/errors';

// Intent definitions
export interface IntentDefinition {
  name: string;
  description: string;
  examples: string[];
  requiredEntities?: string[];
  optionalEntities?: string[];
}

// Intent recognition result
export interface IntentResult {
  intent: string;
  confidence: number;
  entities: Record<string, unknown>;
  suggestedActions: Array<{
    type: string;
    label: string;
    parameters?: Record<string, unknown>;
  }>;
}

// Intent registry
const INTENTS: IntentDefinition[] = [
  {
    name: 'email_query',
    description: 'User wants to check, search, summarize, or manage emails',
    examples: [
      'Show me my recent emails',
      'Summarize my inbox',
      'Reply to the last email',
      'Search for emails from John',
      'What emails do I have?',
      'Check my inbox',
      'Draft a reply to Sarah',
    ],
    requiredEntities: [],
    optionalEntities: ['action', 'emailId', 'query', 'sender'],
  },
  {
    name: 'calendar_query',
    description: 'User wants to check schedule, create events, or manage calendar',
    examples: [
      'What meetings do I have today?',
      'Schedule a meeting tomorrow at 2pm',
      'Show my calendar',
      'Book a meeting with the team',
      'When am I free?',
      'Add an event',
      'Remind me about the presentation',
    ],
    requiredEntities: [],
    optionalEntities: ['action', 'date', 'time', 'duration', 'attendees', 'title'],
  },
  {
    name: 'document_query',
    description: 'User wants to create, edit, or manage documents',
    examples: [
      'Create a proposal',
      'Draft a contract',
      'Generate a report',
      'Show document templates',
      'Check document status',
      'Approve the document',
      'Create an invoice',
    ],
    requiredEntities: [],
    optionalEntities: ['action', 'template', 'documentId', 'variables'],
  },
  {
    name: 'knowledge_query',
    description: 'User is asking a question that might be answered from knowledge base',
    examples: [
      'What is our refund policy?',
      'How do I reset my password?',
      'Tell me about our product features',
      'What are our office hours?',
      'Search the knowledge base for onboarding',
    ],
    requiredEntities: ['query'],
    optionalEntities: ['collectionIds'],
  },
  {
    name: 'workflow_trigger',
    description: 'User wants to trigger an automated workflow',
    examples: [
      'Run the monthly report',
      'Trigger onboarding for new hire',
      'Start the approval process',
      'Execute the backup workflow',
    ],
    requiredEntities: ['workflowName'],
    optionalEntities: ['parameters'],
  },
  {
    name: 'help_request',
    description: 'User is asking for help or wants to know what I can do',
    examples: [
      'What can you do?',
      'Help',
      'How does this work?',
      'Show me the menu',
      'What are my options?',
      'I need assistance',
    ],
    requiredEntities: [],
    optionalEntities: [],
  },
  {
    name: 'greeting',
    description: 'User is greeting or starting a conversation',
    examples: [
      'Hello',
      'Hi there',
      'Good morning',
      'Hey',
      'How are you?',
    ],
    requiredEntities: [],
    optionalEntities: [],
  },
  {
    name: 'goodbye',
    description: 'User is ending the conversation',
    examples: [
      'Goodbye',
      'Bye',
      'See you later',
      'Thanks, bye',
      'That\'s all',
    ],
    requiredEntities: [],
    optionalEntities: [],
  },
  {
    name: 'general_chat',
    description: 'General conversation not related to specific business functions',
    examples: [
      'How\'s the weather?',
      'Tell me a joke',
      'What do you think about AI?',
      'Thanks for your help',
    ],
    requiredEntities: [],
    optionalEntities: [],
  },
];

// System prompt for intent recognition
const INTENT_RECOGNITION_PROMPT = `You are an intent recognition system for a business AI assistant.
Your task is to analyze the user's message and classify it into one of the predefined intents.

Available intents:
${INTENTS.map((i) => `
${i.name}: ${i.description}
Examples: ${i.examples.slice(0, 3).join(', ')}`)
  .join('\n')}

Respond with a JSON object in this exact format:
{
  "intent": "intent_name",
  "confidence": 0.95,
  "entities": {
    "key": "value"
  },
  "suggestedActions": [
    {
      "type": "action_type",
      "label": "Human readable label",
      "parameters": {}
    }
  ]
}

Rules:
1. Confidence must be between 0 and 1
2. Only use intent names from the list above
3. Extract all relevant entities from the message
4. If the intent is unclear, use "general_chat" with lower confidence
5. Suggested actions should help the user complete their goal`;

/**
 * Recognize intent from user message
 */
export const recognizeIntent = async (
  message: string,
  context?: {
    sessionContext?: Record<string, unknown>;
    conversationHistory?: Array<{ role: string; content: string }>;
    messageType?: string;
  }
): Promise<IntentResult> => {
  const cacheKey = `intent:${hashMessage(message)}`;
  
  // Check cache first
  const cached = await cache.get<IntentResult>(cacheKey);
  if (cached && cached.confidence > 0.8) {
    logger.debug('Intent cache hit', { intent: cached.intent });
    return cached;
  }

  try {
    // Build messages for LLM
    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: INTENT_RECOGNITION_PROMPT },
    ];

    // Add conversation history for context
    if (context?.conversationHistory && context.conversationHistory.length > 0) {
      messages.push(...context.conversationHistory.slice(-5));
    }

    // Add current message
    messages.push({ role: 'user', content: message });

    // Get intent from LLM
    const response = await generateResponse({
      messages,
      temperature: 0.1, // Low temperature for consistent results
      responseFormat: 'json',
    });

    // Parse result
    const result = parseIntentResponse(response.content);

    // Validate intent
    const validIntent = INTENTS.find((i) => i.name === result.intent);
    if (!validIntent) {
      result.intent = 'general_chat';
      result.confidence = 0.5;
    }

    // Enhance with context
    const enhancedResult = enhanceWithContext(result, context?.sessionContext);

    // Cache result
    await cache.set(cacheKey, enhancedResult, 300); // 5 minutes

    logger.info('Intent recognized', {
      intent: enhancedResult.intent,
      confidence: enhancedResult.confidence,
      entities: Object.keys(enhancedResult.entities),
    });

    return enhancedResult;
  } catch (error) {
    logger.error('Intent recognition failed', {
      error: error instanceof Error ? error.message : String(error),
      message: message.slice(0, 100),
    });

    // Return fallback intent
    return {
      intent: 'general_chat',
      confidence: 0.3,
      entities: { rawMessage: message },
      suggestedActions: [
        { type: 'help', label: 'Show help options' },
      ],
    };
  }
};

/**
 * Parse intent response from LLM
 */
const parseIntentResponse = (content: string): IntentResult => {
  try {
    // Try to parse JSON directly
    const parsed = JSON.parse(content);
    
    return {
      intent: parsed.intent || 'general_chat',
      confidence: Math.min(Math.max(parsed.confidence || 0.5, 0), 1),
      entities: parsed.entities || {},
      suggestedActions: parsed.suggestedActions || [],
    };
  } catch {
    // Try to extract JSON from markdown
    const jsonMatch = content.match(/```json\n?([\s\S]*?)\n?```/) ||
                      content.match(/\{[\s\S]*\}/);
    
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[1] || jsonMatch[0]);
        return {
          intent: parsed.intent || 'general_chat',
          confidence: Math.min(Math.max(parsed.confidence || 0.5, 0), 1),
          entities: parsed.entities || {},
          suggestedActions: parsed.suggestedActions || [],
        };
      } catch {
        // Fall through to default
      }
    }

    // Default fallback
    return {
      intent: 'general_chat',
      confidence: 0.3,
      entities: {},
      suggestedActions: [],
    };
  }
};

/**
 * Enhance intent result with session context
 */
const enhanceWithContext = (
  result: IntentResult,
  sessionContext?: Record<string, unknown>
): IntentResult => {
  if (!sessionContext) return result;

  // Merge with pending action from context
  if (sessionContext.pendingAction) {
    result.entities = {
      ...result.entities,
      pendingAction: sessionContext.pendingAction,
    };
  }

  // Add conversation state
  if (sessionContext.conversationState) {
    result.entities = {
      ...result.entities,
      conversationState: sessionContext.conversationState,
    };
  }

  return result;
};

/**
 * Hash message for caching
 */
const hashMessage = (message: string): string => {
  let hash = 0;
  const normalized = message.toLowerCase().trim();
  
  for (let i = 0; i < normalized.length; i++) {
    const char = normalized.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  
  return hash.toString(16);
};

/**
 * Get intent definitions
 */
export const getIntentDefinitions = (): IntentDefinition[] => {
  return INTENTS;
};

/**
 * Add custom intent
 */
export const addIntent = (intent: IntentDefinition): void => {
  INTENTS.push(intent);
  logger.info(`Custom intent added: ${intent.name}`);
};

/**
 * Batch intent recognition
 */
export const recognizeIntentsBatch = async (
  messages: string[]
): Promise<IntentResult[]> => {
  const results = await Promise.all(
    messages.map((msg) => recognizeIntent(msg))
  );
  return results;
};
