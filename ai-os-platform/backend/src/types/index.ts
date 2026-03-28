/**
 * Core Type Definitions
 * 
 * Shared types used across the entire application.
 */

// ============================================
// BASE TYPES
// ============================================

export interface Timestamps {
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date | null;
}

export interface TenantScoped {
  tenantId: string;
}

export interface UserScoped {
  userId: string;
}

export type EntityStatus = 'active' | 'inactive' | 'suspended' | 'deleted';
export type PlanType = 'free' | 'starter' | 'professional' | 'enterprise';

// ============================================
// AUTH TYPES
// ============================================

export interface User {
  id: string;
  tenantId: string;
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber?: string;
  whatsappNumber?: string;
  avatarUrl?: string;
  emailVerifiedAt?: Date;
  phoneVerifiedAt?: Date;
  lastLoginAt?: Date;
  status: EntityStatus;
  preferences: Record<string, unknown>;
}

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  plan: PlanType;
  status: EntityStatus;
  settings: Record<string, unknown>;
  limits: TenantLimits;
  billingEmail?: string;
  subscriptionExpiresAt?: Date;
}

export interface TenantLimits {
  maxUsers: number;
  maxDocuments: number;
  maxStorageMb: number;
  apiCallsPerDay: number;
  aiTokensPerMonth: number;
}

export interface OAuthConnection {
  id: string;
  userId: string;
  provider: 'google' | 'microsoft' | 'slack';
  providerUserId: string;
  accessToken: string;
  refreshToken?: string;
  tokenExpiresAt?: Date;
  scopes: string[];
  metadata: Record<string, unknown>;
}

export interface JWTPayload {
  userId: string;
  tenantId: string;
  email: string;
  roles: string[];
  permissions: string[];
  iat: number;
  exp: number;
}

export interface AuthenticatedRequest {
  user: User;
  tenant: Tenant;
  permissions: string[];
}

// ============================================
// WHATSAPP TYPES
// ============================================

export interface WhatsAppSession {
  id: string;
  tenantId: string;
  userId?: string;
  phoneNumber: string;
  waId: string;
  profileName?: string;
  status: 'active' | 'inactive' | 'blocked';
  lastInteractionAt: Date;
  context: WhatsAppContext;
  metadata: Record<string, unknown>;
}

export interface WhatsAppContext {
  lastIntent?: string;
  pendingAction?: string;
  conversationState?: string;
  data?: Record<string, unknown>;
}

export interface Conversation {
  id: string;
  tenantId: string;
  userId?: string;
  whatsappSessionId?: string;
  type: 'whatsapp' | 'email' | 'internal';
  status: 'active' | 'archived' | 'closed';
  title?: string;
  context: Record<string, unknown>;
  metadata: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
  closedAt?: Date;
}

export interface Message {
  id: string;
  tenantId: string;
  conversationId: string;
  userId?: string;
  direction: 'inbound' | 'outbound';
  type: MessageType;
  content: string;
  mediaUrl?: string;
  mediaMimeType?: string;
  mediaCaption?: string;
  waMessageId?: string;
  intent?: string;
  intentConfidence?: number;
  entities: Record<string, unknown>;
  actions: MessageAction[];
  status: MessageStatus;
  errorMessage?: string;
  sentAt?: Date;
  deliveredAt?: Date;
  readAt?: Date;
  createdAt: Date;
}

export type MessageType = 'text' | 'image' | 'document' | 'audio' | 'video' | 'location' | 'template' | 'interactive';
export type MessageStatus = 'pending' | 'sent' | 'delivered' | 'read' | 'failed';

export interface MessageAction {
  type: string;
  label: string;
  data: Record<string, unknown>;
}

// WhatsApp Webhook Types
export interface WhatsAppWebhookEntry {
  id: string;
  changes: WhatsAppWebhookChange[];
}

export interface WhatsAppWebhookChange {
  value: WhatsAppWebhookValue;
  field: string;
}

export interface WhatsAppWebhookValue {
  messaging_product: string;
  metadata: {
    display_phone_number: string;
    phone_number_id: string;
  };
  contacts?: WhatsAppContact[];
  messages?: WhatsAppMessage[];
  statuses?: WhatsAppStatus[];
}

export interface WhatsAppContact {
  wa_id: string;
  profile: {
    name: string;
  };
}

export interface WhatsAppMessage {
  id: string;
  from: string;
  timestamp: string;
  type: string;
  text?: { body: string };
  image?: WhatsAppMedia;
  document?: WhatsAppMedia & { filename: string };
  audio?: WhatsAppMedia;
  video?: WhatsAppMedia;
  location?: WhatsAppLocation;
  context?: {
    message_id: string;
  };
}

export interface WhatsAppMedia {
  id: string;
  mime_type: string;
  caption?: string;
  sha256?: string;
}

export interface WhatsAppLocation {
  latitude: number;
  longitude: number;
  name?: string;
  address?: string;
}

export interface WhatsAppStatus {
  id: string;
  status: 'sent' | 'delivered' | 'read' | 'failed';
  timestamp: string;
  recipient_id: string;
  conversation?: {
    id: string;
    origin: { type: string };
  };
  errors?: WhatsAppError[];
}

export interface WhatsAppError {
  code: number;
  title: string;
  message?: string;
  error_data?: {
    details: string;
  };
}

// ============================================
// EMAIL TYPES
// ============================================

export interface EmailAccount {
  id: string;
  tenantId: string;
  userId: string;
  emailAddress: string;
  provider: 'gmail' | 'outlook' | 'imap';
  accessToken: string;
  refreshToken?: string;
  tokenExpiresAt?: Date;
  syncEnabled: boolean;
  lastSyncAt?: Date;
  syncHistoryId?: string;
  settings: Record<string, unknown>;
  status: 'active' | 'error' | 'disconnected';
}

export interface Email {
  id: string;
  tenantId: string;
  userId: string;
  emailAccountId: string;
  gmailMessageId?: string;
  gmailThreadId?: string;
  direction: 'inbound' | 'outbound';
  fromAddress: string;
  toAddresses: string[];
  ccAddresses: string[];
  bccAddresses: string[];
  subject?: string;
  bodyText?: string;
  bodyHtml?: string;
  aiSummary?: string;
  aiReplySuggestion?: string;
  labels: string[];
  isRead: boolean;
  isImportant: boolean;
  isStarred: boolean;
  receivedAt?: Date;
  sentAt?: Date;
}

// ============================================
// CALENDAR TYPES
// ============================================

export interface CalendarAccount {
  id: string;
  tenantId: string;
  userId: string;
  provider: 'google' | 'outlook' | 'caldav';
  providerCalendarId: string;
  calendarName?: string;
  accessToken: string;
  refreshToken?: string;
  tokenExpiresAt?: Date;
  syncEnabled: boolean;
  lastSyncAt?: Date;
  syncToken?: string;
  color?: string;
  timezone: string;
  status: 'active' | 'error' | 'disconnected';
}

export interface CalendarEvent {
  id: string;
  tenantId: string;
  userId: string;
  calendarAccountId: string;
  providerEventId?: string;
  title: string;
  description?: string;
  location?: string;
  startTime: Date;
  endTime: Date;
  timezone: string;
  isAllDay: boolean;
  recurrenceRule?: string;
  attendees: EventAttendee[];
  reminders: EventReminder[];
  status: 'confirmed' | 'tentative' | 'cancelled';
  visibility: 'default' | 'public' | 'private';
  sourceMessageId?: string;
  createdViaNlp: boolean;
}

export interface EventAttendee {
  email: string;
  name?: string;
  responseStatus?: 'needsAction' | 'declined' | 'tentative' | 'accepted';
  optional?: boolean;
}

export interface EventReminder {
  method: 'email' | 'popup' | 'whatsapp';
  minutes: number;
}

// ============================================
// DOCUMENT TYPES
// ============================================

export interface DocumentTemplate {
  id: string;
  tenantId: string;
  createdBy: string;
  name: string;
  slug: string;
  description?: string;
  category?: string;
  content: string;
  variables: TemplateVariable[];
  defaultValues: Record<string, unknown>;
  aiPrompt?: string;
  formatConfig: DocumentFormatConfig;
  isSystem: boolean;
  isActive: boolean;
  usageCount: number;
}

export interface TemplateVariable {
  name: string;
  type: 'text' | 'number' | 'date' | 'select' | 'user' | 'organization';
  label: string;
  required: boolean;
  defaultValue?: unknown;
  options?: string[];
  description?: string;
}

export interface DocumentFormatConfig {
  defaultFormat: 'pdf' | 'docx';
  allowEdit: boolean;
  headerTemplate?: string;
  footerTemplate?: string;
  styles?: Record<string, unknown>;
}

export interface Document {
  id: string;
  tenantId: string;
  createdBy: string;
  templateId?: string;
  title: string;
  description?: string;
  content: string;
  variables: Record<string, unknown>;
  status: DocumentStatus;
  version: number;
  parentDocumentId?: string;
  assignedReviewerId?: string;
  reviewedBy?: string;
  reviewedAt?: Date;
  reviewNotes?: string;
  approvedBy?: string;
  approvedAt?: Date;
  approvalNotes?: string;
  publishedUrl?: string;
  storageKey?: string;
  fileSize?: number;
  mimeType?: string;
  metadata: Record<string, unknown>;
}

export type DocumentStatus = 'draft' | 'pending_review' | 'approved' | 'rejected' | 'published' | 'archived';

export interface DocumentApproval {
  id: string;
  documentId: string;
  approverId: string;
  requestedBy: string;
  status: 'pending' | 'approved' | 'rejected' | 'delegated';
  notes?: string;
  requestedAt: Date;
  respondedAt?: Date;
  whatsappNotificationSent: boolean;
  whatsappNotificationSentAt?: Date;
}

// ============================================
// KNOWLEDGE BASE TYPES
// ============================================

export interface KnowledgeCollection {
  id: string;
  tenantId: string;
  createdBy: string;
  name: string;
  description?: string;
  slug: string;
  config: CollectionConfig;
  documentCount: number;
  totalChunks: number;
  isActive: boolean;
  accessControl: AccessControlConfig;
}

export interface CollectionConfig {
  chunkSize: number;
  chunkOverlap: number;
  embeddingModel: string;
  searchStrategy: 'semantic' | 'hybrid' | 'keyword';
}

export interface AccessControlConfig {
  type: 'tenant_wide' | 'restricted' | 'private';
  allowedUsers?: string[];
  allowedRoles?: string[];
}

export interface KnowledgeDocument {
  id: string;
  tenantId: string;
  collectionId: string;
  uploadedBy: string;
  title: string;
  description?: string;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  storageKey: string;
  storageUrl: string;
  extractedText?: string;
  textHash?: string;
  chunkCount: number;
  processingStatus: ProcessingStatus;
  processingError?: string;
  processingStartedAt?: Date;
  processingCompletedAt?: Date;
  metadata: Record<string, unknown>;
  sourceUrl?: string;
}

export type ProcessingStatus = 'pending' | 'processing' | 'chunked' | 'embedding' | 'completed' | 'failed';

export interface KnowledgeChunk {
  id: string;
  tenantId: string;
  documentId: string;
  collectionId: string;
  chunkIndex: number;
  content: string;
  tokenCount?: number;
  charCount?: number;
  metadata: Record<string, unknown>;
}

export interface KnowledgeQuery {
  id: string;
  tenantId: string;
  userId?: string;
  conversationId?: string;
  queryText: string;
  collectionIds: string[];
  filters: Record<string, unknown>;
  topK: number;
  results: QueryResult[];
  responseText?: string;
  sourcesUsed: string[];
  latencyMs?: number;
  tokensUsed?: number;
  userFeedback?: -1 | 0 | 1;
  feedbackText?: string;
}

export interface QueryResult {
  chunkId: string;
  documentId: string;
  content: string;
  score: number;
  metadata: Record<string, unknown>;
}

// ============================================
// AI TYPES
// ============================================

export interface IntentRecognitionResult {
  intent: string;
  confidence: number;
  entities: Record<string, unknown>;
  suggestedActions: AIAction[];
}

export interface AIAction {
  type: string;
  label: string;
  description?: string;
  parameters?: Record<string, unknown>;
}

export interface LLMRequest {
  model?: string;
  messages: LLMMessage[];
  temperature?: number;
  maxTokens?: number;
  functions?: LLMFunction[];
  responseFormat?: 'text' | 'json';
}

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant' | 'function';
  content: string;
  name?: string;
  function_call?: {
    name: string;
    arguments: string;
  };
}

export interface LLMFunction {
  name: string;
  description: string;
  parameters: {
    type: string;
    properties: Record<string, unknown>;
    required?: string[];
  };
}

export interface LLMResponse {
  content: string;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  functionCall?: {
    name: string;
    arguments: Record<string, unknown>;
  };
  model: string;
  latencyMs: number;
}

export interface EmbeddingRequest {
  texts: string[];
  model?: string;
}

export interface EmbeddingResponse {
  embeddings: number[][];
  usage: {
    promptTokens: number;
    totalTokens: number;
  };
  model: string;
}

// ============================================
// WORKFLOW TYPES
// ============================================

export interface Workflow {
  id: string;
  tenantId: string;
  createdBy: string;
  name: string;
  description?: string;
  triggerType: 'webhook' | 'schedule' | 'message' | 'email' | 'manual' | 'event';
  triggerConfig: Record<string, unknown>;
  steps: WorkflowStep[];
  isActive: boolean;
  executionCount: number;
  successCount: number;
  failureCount: number;
  lastExecutedAt?: Date;
}

export interface WorkflowStep {
  id: string;
  name: string;
  type: 'action' | 'condition' | 'delay' | 'notification' | 'ai';
  config: Record<string, unknown>;
  nextSteps?: string[];
  onError?: string;
}

export interface WorkflowExecution {
  id: string;
  tenantId: string;
  workflowId: string;
  triggeredBy?: string;
  triggerEvent?: Record<string, unknown>;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  currentStep: number;
  stepResults: StepResult[];
  errorMessage?: string;
  startedAt: Date;
  completedAt?: Date;
  durationMs?: number;
}

export interface StepResult {
  stepId: string;
  status: 'success' | 'failed' | 'skipped';
  output?: Record<string, unknown>;
  error?: string;
  startedAt: Date;
  completedAt?: Date;
}

// ============================================
// AUDIT & LOGGING TYPES
// ============================================

export interface AuditLog {
  id: string;
  tenantId: string;
  userId?: string;
  action: string;
  entityType: string;
  entityId?: string;
  oldValues?: Record<string, unknown>;
  newValues?: Record<string, unknown>;
  metadata: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
  createdAt: Date;
}

// ============================================
// API RESPONSE TYPES
// ============================================

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: ApiError;
  meta?: ResponseMeta;
}

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
  stack?: string;
}

export interface ResponseMeta {
  page?: number;
  limit?: number;
  total?: number;
  totalPages?: number;
  hasNext?: boolean;
  hasPrev?: boolean;
}

export interface PaginatedResponse<T> {
  items: T[];
  meta: ResponseMeta;
}

// ============================================
// QUEUE JOB TYPES
// ============================================

export interface QueueJob<T = unknown> {
  id: string;
  name: string;
  data: T;
  opts?: {
    delay?: number;
    priority?: number;
    attempts?: number;
    backoff?: {
      type: 'fixed' | 'exponential';
      delay: number;
    };
  };
}

export interface WhatsAppJobData {
  type: 'send_message' | 'process_webhook' | 'update_status';
  tenantId: string;
  sessionId?: string;
  messageId?: string;
  payload?: unknown;
}

export interface EmailSyncJobData {
  type: 'sync_account' | 'fetch_history' | 'send_email';
  tenantId: string;
  userId: string;
  accountId: string;
  payload?: unknown;
}

export interface DocumentJobData {
  type: 'generate_ai_draft' | 'export_pdf' | 'export_docx' | 'send_for_approval';
  tenantId: string;
  documentId: string;
  userId: string;
  payload?: unknown;
}

export interface KnowledgeJobData {
  type: 'process_document' | 'generate_embeddings' | 'update_index';
  tenantId: string;
  documentId: string;
  collectionId: string;
  payload?: unknown;
}
