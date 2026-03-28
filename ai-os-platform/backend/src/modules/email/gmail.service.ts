/**
 * Gmail Integration Service
 * 
 * Handles Gmail API operations including email sync, sending,
 * and AI-powered summarization and reply generation.
 */

import { google, gmail_v1 } from 'googleapis';
import { decode } from 'base64-arraybuffer';
import { config } from '@config/index';
import { logger } from '@shared/logger';
import { cache } from '@shared/cache/redis';
import { withRetry, ExternalServiceError } from '@shared/errors';
import { generateEmailReply, summarizeText } from '@modules/ai/llm.service';
import type { EmailAccount, Email } from '@types/index';

// Gmail API scopes
export const GMAIL_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/gmail.labels',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/calendar.events',
];

// OAuth2 client
const oauth2Client = new google.auth.OAuth2(
  config.googleClientId,
  config.googleClientSecret,
  config.googleRedirectUri
);

/**
 * Get Gmail API client for user
 */
export const getGmailClient = (accessToken: string, refreshToken?: string) => {
  oauth2Client.setCredentials({
    access_token: accessToken,
    refresh_token: refreshToken,
  });

  return google.gmail({ version: 'v1', auth: oauth2Client });
};

/**
 * Refresh access token
 */
export const refreshAccessToken = async (
  refreshToken: string
): Promise<{ accessToken: string; expiresAt: Date }> => {
  try {
    oauth2Client.setCredentials({
      refresh_token: refreshToken,
    });

    const { credentials } = await oauth2Client.refreshAccessToken();

    return {
      accessToken: credentials.access_token!,
      expiresAt: new Date(credentials.expiry_date!),
    };
  } catch (error) {
    logger.error('Failed to refresh access token', {
      error: error instanceof Error ? error.message : String(error),
    });
    throw new ExternalServiceError('Google', 'Token refresh failed');
  }
};

// ============================================
// EMAIL SYNC OPERATIONS
// ============================================

/**
 * Sync emails from Gmail
 */
export const syncEmails = async (
  account: EmailAccount,
  options?: {
    maxResults?: number;
    historyId?: string;
    query?: string;
  }
): Promise<{
  emails: Partial<Email>[];
  historyId: string;
  nextPageToken?: string;
}> => {
  return withRetry(async () => {
    const gmail = getGmailClient(account.accessToken, account.refreshToken);

    // Check if token needs refresh
    if (account.tokenExpiresAt && account.tokenExpiresAt < new Date()) {
      const refreshed = await refreshAccessToken(account.refreshToken!);
      oauth2Client.setCredentials({
        access_token: refreshed.accessToken,
      });
    }

    // Build query
    const query = options?.query || 'in:inbox';
    const maxResults = options?.maxResults || 50;

    // List messages
    const listResponse = await gmail.users.messages.list({
      userId: 'me',
      q: query,
      maxResults,
      pageToken: options?.historyId as unknown as string,
    });

    const messages = listResponse.data.messages || [];
    const emails: Partial<Email>[] = [];

    // Fetch full details for each message
    for (const message of messages.slice(0, 10)) { // Limit to 10 for performance
      if (message.id) {
        try {
          const email = await fetchEmailDetails(gmail, message.id);
          emails.push(email);
        } catch (error) {
          logger.warn(`Failed to fetch email ${message.id}`, { error });
        }
      }
    }

    // Get latest history ID
    const profile = await gmail.users.getProfile({ userId: 'me' });

    logger.info(`Synced ${emails.length} emails for ${account.emailAddress}`, {
      historyId: profile.data.historyId,
    });

    return {
      emails,
      historyId: profile.data.historyId || '',
      nextPageToken: listResponse.data.nextPageToken || undefined,
    };
  }, {
    maxAttempts: 3,
    retryableErrors: ['ECONNRESET', 'ETIMEDOUT', '401'],
  });
};

/**
 * Fetch full email details
 */
const fetchEmailDetails = async (
  gmail: gmail_v1.Gmail,
  messageId: string
): Promise<Partial<Email>> => {
  const response = await gmail.users.messages.get({
    userId: 'me',
    id: messageId,
    format: 'full',
  });

  const message = response.data;
  const headers = message.payload?.headers || [];

  const getHeader = (name: string): string | undefined => {
    return headers.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value;
  };

  // Parse addresses
  const parseAddresses = (headerValue?: string): string[] => {
    if (!headerValue) return [];
    return headerValue.split(',').map((a) => a.trim());
  };

  // Extract body
  const { textBody, htmlBody } = extractBody(message.payload);

  return {
    gmailMessageId: messageId,
    gmailThreadId: message.threadId,
    direction: 'inbound',
    fromAddress: getHeader('from') || '',
    toAddresses: parseAddresses(getHeader('to')),
    ccAddresses: parseAddresses(getHeader('cc')),
    bccAddresses: parseAddresses(getHeader('bcc')),
    subject: getHeader('subject') || '',
    bodyText: textBody,
    bodyHtml: htmlBody,
    labels: message.labelIds || [],
    isRead: !message.labelIds?.includes('UNREAD'),
    isImportant: message.labelIds?.includes('IMPORTANT') || false,
    isStarred: message.labelIds?.includes('STARRED') || false,
    receivedAt: new Date(parseInt(message.internalDate || '0')),
  };
};

/**
 * Extract text and HTML body from message parts
 */
const extractBody = (
  payload?: gmail_v1.Schema$MessagePart
): { textBody?: string; htmlBody?: string } => {
  let textBody = '';
  let htmlBody = '';

  const decodeBody = (data?: string): string => {
    if (!data) return '';
    try {
      return Buffer.from(data, 'base64').toString('utf-8');
    } catch {
      return '';
    }
  };

  const processPart = (part?: gmail_v1.Schema$MessagePart) => {
    if (!part) return;

    const mimeType = part.mimeType || '';

    if (mimeType === 'text/plain' && part.body?.data) {
      textBody = decodeBody(part.body.data);
    } else if (mimeType === 'text/html' && part.body?.data) {
      htmlBody = decodeBody(part.body.data);
    } else if (part.parts) {
      part.parts.forEach(processPart);
    }
  };

  processPart(payload);

  return { textBody, htmlBody };
};

// ============================================
// EMAIL SENDING
// ============================================

/**
 * Send email via Gmail
 */
export const sendEmail = async (
  account: EmailAccount,
  options: {
    to: string[];
    cc?: string[];
    bcc?: string[];
    subject: string;
    bodyText: string;
    bodyHtml?: string;
    threadId?: string;
  }
): Promise<{ messageId: string; threadId: string }> => {
  return withRetry(async () => {
    const gmail = getGmailClient(account.accessToken, account.refreshToken);

    // Build email content
    const emailLines = [
      `To: ${options.to.join(', ')}`,
      options.cc?.length ? `Cc: ${options.cc.join(', ')}` : '',
      `Subject: ${options.subject}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=utf-8',
      '',
      options.bodyText,
    ].filter(Boolean);

    const email = emailLines.join('\r\n');
    const encodedEmail = Buffer.from(email)
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    const response = await gmail.users.messages.send({
      userId: 'me',
      requestBody: {
        raw: encodedEmail,
        threadId: options.threadId,
      },
    });

    logger.info(`Email sent from ${account.emailAddress}`, {
      to: options.to,
      subject: options.subject,
      messageId: response.data.id,
    });

    return {
      messageId: response.data.id || '',
      threadId: response.data.threadId || '',
    };
  });
};

// ============================================
// AI-POWERED FEATURES
// ============================================

/**
 * Summarize recent emails
 */
export const summarizeEmails = async (
  emails: Array<{ subject?: string; bodyText?: string; fromAddress: string }>,
  options?: { maxLength?: number }
): Promise<string> => {
  if (emails.length === 0) {
    return 'You have no emails to summarize.';
  }

  // Combine email content
  const emailTexts = emails.map((email) =>
    `From: ${email.fromAddress}\nSubject: ${email.subject}\n\n${email.bodyText?.slice(0, 500)}`
  );

  const combinedText = emailTexts.join('\n\n---\n\n');

  const summary = await summarizeText(combinedText, {
    maxLength: options?.maxLength || 500,
    style: 'bullet_points',
  });

  return summary;
};

/**
 * Generate AI reply to email
 */
export const generateReply = async (
  email: { subject?: string; bodyText?: string; fromAddress: string },
  options?: {
    tone?: 'professional' | 'friendly' | 'formal';
    context?: string;
  }
): Promise<string> => {
  const emailContent = `Subject: ${email.subject}\nFrom: ${email.fromAddress}\n\n${email.bodyText}`;

  const reply = await generateEmailReply(emailContent, {
    tone: options?.tone || 'professional',
    context: options?.context,
  });

  return reply;
};

/**
 * Categorize emails by priority
 */
export const categorizeEmails = async (
  emails: Array<{ subject?: string; bodyText?: string; fromAddress: string }>
): Promise<
  Array<{
    email: typeof emails[0];
    category: 'urgent' | 'important' | 'normal' | 'low';
    reason: string;
  }>
> => {
  const categorized = await Promise.all(
    emails.map(async (email) => {
      const content = `Subject: ${email.subject}\nFrom: ${email.fromAddress}\n\n${email.bodyText?.slice(0, 1000)}`;

      const response = await generateEmailReply(content, {
        tone: 'professional',
        context: 'Categorize this email as urgent, important, normal, or low priority. Reply with just the category.',
      });

      const category = response.toLowerCase().includes('urgent')
        ? 'urgent'
        : response.toLowerCase().includes('important')
        ? 'important'
        : response.toLowerCase().includes('low')
        ? 'low'
        : 'normal';

      return {
        email,
        category,
        reason: `AI categorized as ${category}`,
      };
    })
  );

  return categorized;
};

// ============================================
// LABEL MANAGEMENT
// ============================================

/**
 * Get Gmail labels
 */
export const getLabels = async (
  account: EmailAccount
): Promise<Array<{ id: string; name: string; type: string }>> => {
  const gmail = getGmailClient(account.accessToken, account.refreshToken);

  const response = await gmail.users.labels.list({ userId: 'me' });

  return (
    response.data.labels?.map((label) => ({
      id: label.id || '',
      name: label.name || '',
      type: label.type || '',
    })) || []
  );
};

/**
 * Modify email labels
 */
export const modifyLabels = async (
  account: EmailAccount,
  messageId: string,
  options: {
    addLabelIds?: string[];
    removeLabelIds?: string[];
  }
): Promise<void> => {
  const gmail = getGmailClient(account.accessToken, account.refreshToken);

  await gmail.users.messages.modify({
    userId: 'me',
    id: messageId,
    requestBody: {
      addLabelIds: options.addLabelIds,
      removeLabelIds: options.removeLabelIds,
    },
  });
};

// ============================================
// AUTHENTICATION
// ============================================

/**
 * Get Google OAuth URL
 */
export const getAuthUrl = (state?: string): string => {
  const authUrl = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: GMAIL_SCOPES,
    prompt: 'consent',
    state,
  });

  return authUrl;
};

/**
 * Exchange code for tokens
 */
export const exchangeCode = async (
  code: string
): Promise<{
  accessToken: string;
  refreshToken?: string;
  expiresAt: Date;
  email: string;
}> => {
  const { tokens } = await oauth2Client.getToken(code);

  // Get user email
  oauth2Client.setCredentials(tokens);
  const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
  const userInfo = await oauth2.userinfo.get();

  return {
    accessToken: tokens.access_token!,
    refreshToken: tokens.refresh_token || undefined,
    expiresAt: new Date(tokens.expiry_date!),
    email: userInfo.data.email!,
  };
};
