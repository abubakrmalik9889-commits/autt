/**
 * RAG (Retrieval-Augmented Generation) Service
 * 
 * Implements the complete knowledge pipeline:
 * - Document ingestion and chunking
 * - Embedding generation
 * - Vector search
 * - Context-aware answer generation
 */

import { Pinecone } from '@pinecone-database/pinecone';
import { config } from '@config/index';
import { logger } from '@shared/logger';
import { generateEmbedding, generateResponse } from '@modules/ai/llm.service';
import { addJob, QUEUE_NAMES } from '@shared/queue/bullmq';
import type {
  KnowledgeCollection,
  KnowledgeDocument,
  KnowledgeChunk,
  KnowledgeQuery,
  QueryResult,
} from '@types/index';

// Initialize Pinecone
const pinecone = new Pinecone({
  apiKey: config.pineconeApiKey,
});

const index = pinecone.index(config.pineconeIndexName);

// ============================================
// DOCUMENT INGESTION
// ============================================

/**
 * Ingest document into knowledge base
 */
export const ingestDocument = async (params: {
  tenantId: string;
  collectionId: string;
  documentId: string;
  title: string;
  content: string;
  metadata?: Record<string, unknown>;
}): Promise<void> => {
  const { tenantId, collectionId, documentId, title, content, metadata } = params;

  logger.info(`Ingesting document: ${title}`, { documentId, collectionId });

  // Get collection config
  const collection = await getCollection(collectionId);
  const { chunkSize, chunkOverlap } = collection.config;

  // Chunk the document
  const chunks = chunkDocument(content, chunkSize, chunkOverlap);

  logger.info(`Document chunked into ${chunks.length} chunks`, { documentId });

  // Generate embeddings and store
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];

    // Generate embedding
    const embedding = await generateEmbedding(chunk);

    // Store in Pinecone
    await index.namespace(tenantId).upsert([
      {
        id: `${documentId}_chunk_${i}`,
        values: embedding,
        metadata: {
          documentId,
          collectionId,
          tenantId,
          chunkIndex: i,
          content: chunk,
          title,
          ...metadata,
        },
      },
    ]);

    // Store chunk in database
    await storeChunk({
      tenantId,
      documentId,
      collectionId,
      chunkIndex: i,
      content: chunk,
      tokenCount: estimateTokens(chunk),
      charCount: chunk.length,
      metadata,
    });
  }

  // Update document status
  await updateDocumentStatus(documentId, 'completed', chunks.length);

  logger.info(`Document ingestion complete: ${title}`, {
    documentId,
    chunks: chunks.length,
  });
};

/**
 * Chunk document into smaller pieces
 */
export const chunkDocument = (
  content: string,
  chunkSize: number = 1000,
  chunkOverlap: number = 200
): string[] => {
  const chunks: string[] = [];
  const sentences = content.match(/[^.!?]+[.!?]+/g) || [content];

  let currentChunk = '';

  for (const sentence of sentences) {
    if (currentChunk.length + sentence.length > chunkSize) {
      if (currentChunk) {
        chunks.push(currentChunk.trim());
      }
      // Start new chunk with overlap
      const words = currentChunk.split(' ');
      const overlapWords = words.slice(-Math.floor(chunkOverlap / 5));
      currentChunk = overlapWords.join(' ') + ' ' + sentence;
    } else {
      currentChunk += sentence;
    }
  }

  if (currentChunk) {
    chunks.push(currentChunk.trim());
  }

  return chunks;
};

// ============================================
// QUERY & RETRIEVAL
// ============================================

/**
 * Query knowledge base
 */
export const queryKnowledge = async (params: {
  tenantId: string;
  query: string;
  collectionIds?: string[];
  topK?: number;
  filters?: Record<string, unknown>;
  userId?: string;
}): Promise<{
  answer: string;
  sources: Array<{ documentId: string; title: string; content: string; score: number }>;
  queryId: string;
}> => {
  const { tenantId, query, collectionIds, topK = 5, filters, userId } = params;

  logger.info(`Knowledge query: ${query.slice(0, 100)}...`, { tenantId });

  // Generate query embedding
  const queryEmbedding = await generateEmbedding(query);

  // Build filter
  const pineconeFilter: Record<string, unknown> = { tenantId };
  if (collectionIds?.length) {
    pineconeFilter.collectionId = { $in: collectionIds };
  }
  if (filters) {
    Object.assign(pineconeFilter, filters);
  }

  // Query Pinecone
  const searchResults = await index.namespace(tenantId).query({
    vector: queryEmbedding,
    topK,
    filter: pineconeFilter,
    includeMetadata: true,
  });

  const matches = searchResults.matches || [];

  logger.info(`Retrieved ${matches.length} relevant chunks`, {
    scores: matches.map((m) => m.score),
  });

  // Format context for LLM
  const contextChunks = matches.map((match) => ({
    content: (match.metadata?.content as string) || '',
    title: (match.metadata?.title as string) || 'Unknown',
    documentId: (match.metadata?.documentId as string) || '',
    score: match.score || 0,
  }));

  const context = contextChunks
    .map((chunk, i) => `[${i + 1}] ${chunk.title}\n${chunk.content}`)
    .join('\n\n');

  // Generate answer with context
  const answer = await generateAnswer(query, context);

  // Store query for analytics
  const queryId = await storeQuery({
    tenantId,
    userId,
    queryText: query,
    queryVector: queryEmbedding,
    collectionIds: collectionIds || [],
    filters,
    topK,
    results: matches.map((m) => ({
      chunkId: m.id,
      documentId: (m.metadata?.documentId as string) || '',
      content: (m.metadata?.content as string) || '',
      score: m.score || 0,
      metadata: m.metadata as Record<string, unknown>,
    })),
    responseText: answer,
    sourcesUsed: contextChunks.map((c) => c.documentId),
  });

  return {
    answer,
    sources: contextChunks.map((c) => ({
      documentId: c.documentId,
      title: c.title,
      content: c.content.slice(0, 200) + '...',
      score: c.score,
    })),
    queryId,
  };
};

/**
 * Generate answer with retrieved context
 */
const generateAnswer = async (query: string, context: string): Promise<string> => {
  const response = await generateResponse({
    messages: [
      {
        role: 'system',
        content: `You are a helpful AI assistant. Answer the user's question based on the provided context.
If the context doesn't contain the answer, say "I don't have enough information to answer that."
Always cite your sources using the [1], [2] format.`,
      },
      {
        role: 'user',
        content: `Context:\n${context}\n\nQuestion: ${query}\n\nAnswer:`,
      },
    ],
    temperature: 0.3,
    maxTokens: 1000,
  });

  return response.content.trim();
};

/**
 * Hybrid search (keyword + semantic)
 */
export const hybridSearch = async (params: {
  tenantId: string;
  query: string;
  collectionIds?: string[];
  topK?: number;
  keywordWeight?: number;
}): Promise<QueryResult[]> => {
  const { tenantId, query, collectionIds, topK = 5, keywordWeight = 0.3 } = params;

  // Semantic search
  const queryEmbedding = await generateEmbedding(query);

  const pineconeFilter: Record<string, unknown> = { tenantId };
  if (collectionIds?.length) {
    pineconeFilter.collectionId = { $in: collectionIds };
  }

  const semanticResults = await index.namespace(tenantId).query({
    vector: queryEmbedding,
    topK: topK * 2,
    filter: pineconeFilter,
    includeMetadata: true,
  });

  // Keyword search (simplified - in production use proper text search)
  const keywords = query.toLowerCase().split(' ');
  const matches = semanticResults.matches || [];

  // Score combining
  const scoredResults = matches.map((match) => {
    const content = ((match.metadata?.content as string) || '').toLowerCase();
    const keywordMatches = keywords.filter((k) => content.includes(k)).length;
    const keywordScore = keywordMatches / keywords.length;

    // Combine scores
    const combinedScore =
      (1 - keywordWeight) * (match.score || 0) + keywordWeight * keywordScore;

    return {
      chunkId: match.id,
      documentId: (match.metadata?.documentId as string) || '',
      content: (match.metadata?.content as string) || '',
      score: combinedScore,
      metadata: match.metadata as Record<string, unknown>,
    };
  });

  // Sort by combined score and return top K
  return scoredResults
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
};

// ============================================
// COLLECTION MANAGEMENT
// ============================================

/**
 * Create knowledge collection
 */
export const createCollection = async (params: {
  tenantId: string;
  createdBy: string;
  name: string;
  description?: string;
  slug: string;
  config?: Partial<KnowledgeCollection['config']>;
}): Promise<KnowledgeCollection> => {
  const collection: KnowledgeCollection = {
    id: `collection_${Date.now()}`,
    tenantId: params.tenantId,
    createdBy: params.createdBy,
    name: params.name,
    description: params.description,
    slug: params.slug,
    config: {
      chunkSize: 1000,
      chunkOverlap: 200,
      embeddingModel: config.openaiEmbeddingModel,
      searchStrategy: 'hybrid',
      ...params.config,
    },
    documentCount: 0,
    totalChunks: 0,
    isActive: true,
    accessControl: { type: 'tenant_wide' },
  };

  // In production, save to database
  logger.info(`Knowledge collection created: ${collection.name}`);

  return collection;
};

/**
 * Get collection by ID
 */
export const getCollection = async (
  collectionId: string
): Promise<KnowledgeCollection> => {
  // In production, fetch from database
  // Return default collection for now
  return {
    id: collectionId,
    tenantId: 'default',
    createdBy: 'system',
    name: 'Default Collection',
    slug: 'default',
    config: {
      chunkSize: 1000,
      chunkOverlap: 200,
      embeddingModel: config.openaiEmbeddingModel,
      searchStrategy: 'hybrid',
    },
    documentCount: 0,
    totalChunks: 0,
    isActive: true,
    accessControl: { type: 'tenant_wide' },
  };
};

// ============================================
// DOCUMENT MANAGEMENT
// ============================================

/**
 * Delete document from knowledge base
 */
export const deleteDocument = async (
  tenantId: string,
  documentId: string
): Promise<void> => {
  // Delete from Pinecone
  const stats = await index.namespace(tenantId).describeIndexStats();
  
  // Query to find all chunks for this document
  const results = await index.namespace(tenantId).query({
    vector: new Array(3072).fill(0),
    topK: 1000,
    filter: { documentId },
    includeMetadata: false,
  });

  const chunkIds = results.matches?.map((m) => m.id) || [];

  if (chunkIds.length > 0) {
    await index.namespace(tenantId).deleteMany(chunkIds);
  }

  // Delete from database
  await deleteDocumentFromDB(documentId);

  logger.info(`Document deleted from knowledge base: ${documentId}`, {
    chunksDeleted: chunkIds.length,
  });
};

/**
 * Update document metadata
 */
export const updateDocumentMetadata = async (
  tenantId: string,
  documentId: string,
  metadata: Record<string, unknown>
): Promise<void> => {
  // Query all chunks for document
  const results = await index.namespace(tenantId).query({
    vector: new Array(3072).fill(0),
    topK: 1000,
    filter: { documentId },
    includeMetadata: true,
  });

  // Update each chunk's metadata
  for (const match of results.matches || []) {
    if (match.id) {
      await index.namespace(tenantId).update({
        id: match.id,
        metadata: {
          ...match.metadata,
          ...metadata,
        },
      });
    }
  }

  logger.info(`Document metadata updated: ${documentId}`);
};

// ============================================
// ANALYTICS
// ============================================

/**
 * Get query statistics
 */
export const getQueryStats = async (
  tenantId: string,
  period: 'day' | 'week' | 'month' = 'week'
): Promise<{
  totalQueries: number;
  avgLatencyMs: number;
  satisfactionRate: number;
  topQueries: string[];
}> => {
  // In production, query analytics database
  return {
    totalQueries: 0,
    avgLatencyMs: 0,
    satisfactionRate: 0,
    topQueries: [],
  };
};

// ============================================
// HELPER FUNCTIONS
// ============================================

const estimateTokens = (text: string): number => {
  return Math.ceil(text.length / 4);
};

const storeChunk = async (chunk: Partial<KnowledgeChunk>): Promise<void> => {
  // In production, save to database
  logger.debug(`Chunk stored: ${chunk.chunkIndex}`);
};

const storeQuery = async (query: Partial<KnowledgeQuery>): Promise<string> => {
  const queryId = `query_${Date.now()}`;
  // In production, save to database
  return queryId;
};

const updateDocumentStatus = async (
  documentId: string,
  status: string,
  chunkCount: number
): Promise<void> => {
  // In production, update database
  logger.debug(`Document ${documentId} status: ${status}, chunks: ${chunkCount}`);
};

const deleteDocumentFromDB = async (documentId: string): Promise<void> => {
  // In production, delete from database
  logger.debug(`Document ${documentId} deleted from DB`);
};
