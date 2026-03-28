/**
 * Central Configuration Module
 * 
 * Loads and validates all environment configuration.
 * Uses Zod for runtime validation to catch config errors early.
 */

import { z } from 'zod';
import dotenv from 'dotenv';
import path from 'path';

// Load .env file
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

// Configuration schema with validation
const configSchema = z.object({
  // Application
  nodeEnv: z.enum(['development', 'production', 'test']).default('development'),
  port: z.coerce.number().default(3000),
  apiVersion: z.string().default('v1'),
  appUrl: z.string().url().default('http://localhost:3000'),
  frontendUrl: z.string().url().default('http://localhost:5173'),
  
  // Security
  jwtSecret: z.string().min(32, 'JWT secret must be at least 32 characters'),
  jwtExpiresIn: z.string().default('7d'),
  encryptionKey: z.string().min(32, 'Encryption key must be 32 characters'),
  webhookSecret: z.string(),
  
  // Database
  databaseUrl: z.string().startsWith('postgresql://'),
  databasePoolSize: z.coerce.number().default(20),
  databaseSsl: z.coerce.boolean().default(false),
  
  // Redis
  redisUrl: z.string().default('redis://localhost:6379'),
  redisDb: z.coerce.number().default(0),
  redisPassword: z.string().optional(),
  
  // Pinecone
  pineconeApiKey: z.string(),
  pineconeIndexName: z.string().default('ai-os-knowledge'),
  pineconeEnvironment: z.string().default('gcp-starter'),
  
  // OpenAI
  openaiApiKey: z.string().startsWith('sk-'),
  openaiOrgId: z.string().optional(),
  openaiDefaultModel: z.string().default('gpt-4o'),
  openaiEmbeddingModel: z.string().default('text-embedding-3-large'),
  
  // Google
  googleClientId: z.string(),
  googleClientSecret: z.string(),
  googleRedirectUri: z.string().url(),
  
  // WhatsApp
  whatsappApiVersion: z.string().default('v18.0'),
  whatsappBusinessAccountId: z.string(),
  whatsappPhoneNumberId: z.string(),
  whatsappAccessToken: z.string(),
  whatsappWebhookVerifyToken: z.string(),
  whatsappAppSecret: z.string(),
  
  // Storage
  storageProvider: z.enum(['s3', 'minio']).default('s3'),
  awsAccessKeyId: z.string().optional(),
  awsSecretAccessKey: z.string().optional(),
  awsRegion: z.string().default('us-east-1'),
  awsS3Bucket: z.string().default('ai-os-documents'),
  s3Endpoint: z.string().optional(),
  minioEndpoint: z.string().optional(),
  minioUseSsl: z.coerce.boolean().default(false),
  minioAccessKey: z.string().optional(),
  minioSecretKey: z.string().optional(),
  minioBucket: z.string().default('ai-os-documents'),
  
  // Email
  smtpHost: z.string().default('smtp.gmail.com'),
  smtpPort: z.coerce.number().default(587),
  smtpUser: z.string(),
  smtpPass: z.string(),
  smtpFromName: z.string().default('AI OS Platform'),
  smtpFromEmail: z.string().email(),
  
  // Logging
  logLevel: z.enum(['error', 'warn', 'info', 'debug']).default('info'),
  logFormat: z.enum(['json', 'pretty']).default('json'),
  logFilePath: z.string().default('./logs'),
  
  // Rate Limiting
  rateLimitWindowMs: z.coerce.number().default(60000),
  rateLimitMaxRequests: z.coerce.number().default(100),
  
  // Feature Flags
  enableWhatsapp: z.coerce.boolean().default(true),
  enableEmailSync: z.coerce.boolean().default(true),
  enableCalendarSync: z.coerce.boolean().default(true),
  enableDocumentAi: z.coerce.boolean().default(true),
  enableKnowledgeBase: z.coerce.boolean().default(true),
  enableWorkflows: z.coerce.boolean().default(true),
  
  // Monitoring
  sentryDsn: z.string().optional(),
  datadogApiKey: z.string().optional(),
});

// Parse and validate configuration
const parseConfig = () => {
  const rawConfig = {
    // Application
    nodeEnv: process.env.NODE_ENV,
    port: process.env.PORT,
    apiVersion: process.env.API_VERSION,
    appUrl: process.env.APP_URL,
    frontendUrl: process.env.FRONTEND_URL,
    
    // Security
    jwtSecret: process.env.JWT_SECRET,
    jwtExpiresIn: process.env.JWT_EXPIRES_IN,
    encryptionKey: process.env.ENCRYPTION_KEY,
    webhookSecret: process.env.WEBHOOK_SECRET,
    
    // Database
    databaseUrl: process.env.DATABASE_URL,
    databasePoolSize: process.env.DATABASE_POOL_SIZE,
    databaseSsl: process.env.DATABASE_SSL,
    
    // Redis
    redisUrl: process.env.REDIS_URL,
    redisDb: process.env.REDIS_DB,
    redisPassword: process.env.REDIS_PASSWORD,
    
    // Pinecone
    pineconeApiKey: process.env.PINECONE_API_KEY,
    pineconeIndexName: process.env.PINECONE_INDEX_NAME,
    pineconeEnvironment: process.env.PINECONE_ENVIRONMENT,
    
    // OpenAI
    openaiApiKey: process.env.OPENAI_API_KEY,
    openaiOrgId: process.env.OPENAI_ORG_ID,
    openaiDefaultModel: process.env.OPENAI_DEFAULT_MODEL,
    openaiEmbeddingModel: process.env.OPENAI_EMBEDDING_MODEL,
    
    // Google
    googleClientId: process.env.GOOGLE_CLIENT_ID,
    googleClientSecret: process.env.GOOGLE_CLIENT_SECRET,
    googleRedirectUri: process.env.GOOGLE_REDIRECT_URI,
    
    // WhatsApp
    whatsappApiVersion: process.env.WHATSAPP_API_VERSION,
    whatsappBusinessAccountId: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID,
    whatsappPhoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID,
    whatsappAccessToken: process.env.WHATSAPP_ACCESS_TOKEN,
    whatsappWebhookVerifyToken: process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN,
    whatsappAppSecret: process.env.WHATSAPP_APP_SECRET,
    
    // Storage
    storageProvider: process.env.STORAGE_PROVIDER,
    awsAccessKeyId: process.env.AWS_ACCESS_KEY_ID,
    awsSecretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    awsRegion: process.env.AWS_REGION,
    awsS3Bucket: process.env.AWS_S3_BUCKET,
    s3Endpoint: process.env.S3_ENDPOINT,
    minioEndpoint: process.env.MINIO_ENDPOINT,
    minioUseSsl: process.env.MINIO_USE_SSL,
    minioAccessKey: process.env.MINIO_ACCESS_KEY,
    minioSecretKey: process.env.MINIO_SECRET_KEY,
    minioBucket: process.env.MINIO_BUCKET,
    
    // Email
    smtpHost: process.env.SMTP_HOST,
    smtpPort: process.env.SMTP_PORT,
    smtpUser: process.env.SMTP_USER,
    smtpPass: process.env.SMTP_PASS,
    smtpFromName: process.env.SMTP_FROM_NAME,
    smtpFromEmail: process.env.SMTP_FROM_EMAIL,
    
    // Logging
    logLevel: process.env.LOG_LEVEL,
    logFormat: process.env.LOG_FORMAT,
    logFilePath: process.env.LOG_FILE_PATH,
    
    // Rate Limiting
    rateLimitWindowMs: process.env.RATE_LIMIT_WINDOW_MS,
    rateLimitMaxRequests: process.env.RATE_LIMIT_MAX_REQUESTS,
    
    // Feature Flags
    enableWhatsapp: process.env.ENABLE_WHATSAPP,
    enableEmailSync: process.env.ENABLE_EMAIL_SYNC,
    enableCalendarSync: process.env.ENABLE_CALENDAR_SYNC,
    enableDocumentAi: process.env.ENABLE_DOCUMENT_AI,
    enableKnowledgeBase: process.env.ENABLE_KNOWLEDGE_BASE,
    enableWorkflows: process.env.ENABLE_WORKFLOWS,
    
    // Monitoring
    sentryDsn: process.env.SENTRY_DSN,
    datadogApiKey: process.env.DATADOG_API_KEY,
  };
  
  const result = configSchema.safeParse(rawConfig);
  
  if (!result.success) {
    console.error('❌ Configuration validation failed:');
    result.error.errors.forEach((error) => {
      console.error(`  - ${error.path.join('.')}: ${error.message}`);
    });
    process.exit(1);
  }
  
  return result.data;
};

export const config = parseConfig();

export type Config = z.infer<typeof configSchema>;

// Feature flag helper
export const isFeatureEnabled = (feature: keyof typeof config): boolean => {
  const featureMap: Record<string, boolean> = {
    enableWhatsapp: config.enableWhatsapp,
    enableEmailSync: config.enableEmailSync,
    enableCalendarSync: config.enableCalendarSync,
    enableDocumentAi: config.enableDocumentAi,
    enableKnowledgeBase: config.enableKnowledgeBase,
    enableWorkflows: config.enableWorkflows,
  };
  
  return featureMap[feature] ?? false;
};

// Environment helpers
export const isDevelopment = () => config.nodeEnv === 'development';
export const isProduction = () => config.nodeEnv === 'production';
export const isTest = () => config.nodeEnv === 'test';
