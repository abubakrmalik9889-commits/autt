/**
 * WhatsApp Service
 * 
 * Core service for WhatsApp Business API integration.
 * Handles message sending, template messages, media handling,
 * and session management.
 */

import axios, { AxiosInstance } from 'axios';
import FormData from 'form-data';
import { config } from '@config/index';
import { logger } from '@shared/logger';
import { cache } from '@shared/cache/redis';
import { withRetry, ExternalServiceError } from '@shared/errors';
import type {
  WhatsAppSession,
  WhatsAppMessage,
  Message,
} from '@types/index';

// WhatsApp API configuration
const API_VERSION = config.whatsappApiVersion;
const PHONE_NUMBER_ID = config.whatsappPhoneNumberId;
const ACCESS_TOKEN = config.whatsappAccessToken;
const BUSINESS_ACCOUNT_ID = config.whatsappBusinessAccountId;

// Axios instance for WhatsApp API
const whatsappApi: AxiosInstance = axios.create({
  baseURL: `https://graph.facebook.com/${API_VERSION}/${PHONE_NUMBER_ID}`,
  headers: {
    Authorization: `Bearer ${ACCESS_TOKEN}`,
    'Content-Type': 'application/json',
  },
  timeout: 30000,
});

// Request interceptor for logging
whatsappApi.interceptors.request.use((request) => {
  logger.debug(`WhatsApp API Request: ${request.method?.toUpperCase()} ${request.url}`);
  return request;
});

// Response interceptor for error handling
whatsappApi.interceptors.response.use(
  (response) => response,
  (error) => {
    logger.error('WhatsApp API error', {
      status: error.response?.status,
      data: error.response?.data,
      url: error.config?.url,
    });
    throw error;
  }
);

// ============================================
// MESSAGE SENDING
// ============================================

/**
 * Send text message
 */
export const sendTextMessage = async (
  to: string,
  text: string,
  options?: {
    previewUrl?: boolean;
    replyToMessageId?: string;
  }
): Promise<{ messageId: string; status: string }> => {
  return withRetry(async () => {
    const payload: Record<string, unknown> = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'text',
      text: {
        body: text,
        preview_url: options?.previewUrl ?? false,
      },
    };

    if (options?.replyToMessageId) {
      payload.context = {
        message_id: options.replyToMessageId,
      };
    }

    const response = await whatsappApi.post('/messages', payload);

    logger.info(`Text message sent to ${to}`, {
      messageId: response.data.messages?.[0]?.id,
    });

    return {
      messageId: response.data.messages?.[0]?.id,
      status: 'sent',
    };
  }, {
    maxAttempts: 3,
    retryableErrors: ['ECONNRESET', 'ETIMEDOUT', '429'],
  });
};

/**
 * Send template message
 */
export const sendTemplateMessage = async (
  to: string,
  templateName: string,
  languageCode: string = 'en',
  components?: unknown[]
): Promise<{ messageId: string; status: string }> => {
  return withRetry(async () => {
    const payload: Record<string, unknown> = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'template',
      template: {
        name: templateName,
        language: {
          code: languageCode,
        },
      },
    };

    if (components) {
      payload.template = {
        ...payload.template,
        components,
      };
    }

    const response = await whatsappApi.post('/messages', payload);

    logger.info(`Template message sent to ${to}`, {
      templateName,
      messageId: response.data.messages?.[0]?.id,
    });

    return {
      messageId: response.data.messages?.[0]?.id,
      status: 'sent',
    };
  });
};

/**
 * Send interactive message with buttons
 */
export const sendInteractiveMessage = async (
  to: string,
  options: {
    header?: { type: 'text' | 'image' | 'video' | 'document'; text?: string; mediaId?: string };
    body: string;
    footer?: string;
    buttons: Array<{ id: string; title: string }>;
  }
): Promise<{ messageId: string; status: string }> => {
  return withRetry(async () => {
    const payload: Record<string, unknown> = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'interactive',
      interactive: {
        type: 'button',
        body: {
          text: options.body,
        },
        action: {
          buttons: options.buttons.map((btn) => ({
            type: 'reply',
            reply: {
              id: btn.id,
              title: btn.title.slice(0, 20), // Max 20 chars
            },
          })),
        },
      },
    };

    if (options.header) {
      payload.interactive = {
        ...payload.interactive,
        header: {
          type: options.header.type,
          ...(options.header.type === 'text'
            ? { text: options.header.text }
            : { [options.header.type]: { id: options.header.mediaId } }),
        },
      };
    }

    if (options.footer) {
      payload.interactive = {
        ...payload.interactive,
        footer: {
          text: options.footer,
        },
      };
    }

    const response = await whatsappApi.post('/messages', payload);

    return {
      messageId: response.data.messages?.[0]?.id,
      status: 'sent',
    };
  });
};

/**
 * Send list message (for multiple options)
 */
export const sendListMessage = async (
  to: string,
  options: {
    header?: string;
    body: string;
    footer?: string;
    buttonText: string;
    sections: Array<{
      title: string;
      rows: Array<{ id: string; title: string; description?: string }>;
    }>;
  }
): Promise<{ messageId: string; status: string }> => {
  return withRetry(async () => {
    const payload: Record<string, unknown> = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'interactive',
      interactive: {
        type: 'list',
        body: {
          text: options.body,
        },
        action: {
          button: options.buttonText.slice(0, 20),
          sections: options.sections,
        },
      },
    };

    if (options.header) {
      payload.interactive = {
        ...payload.interactive,
        header: {
          type: 'text',
          text: options.header,
        },
      };
    }

    if (options.footer) {
      payload.interactive = {
        ...payload.interactive,
        footer: {
          text: options.footer,
        },
      };
    }

    const response = await whatsappApi.post('/messages', payload);

    return {
      messageId: response.data.messages?.[0]?.id,
      status: 'sent',
    };
  });
};

/**
 * Send media message
 */
export const sendMediaMessage = async (
  to: string,
  type: 'image' | 'document' | 'audio' | 'video',
  mediaId: string,
  options?: {
    caption?: string;
    filename?: string;
  }
): Promise<{ messageId: string; status: string }> => {
  return withRetry(async () => {
    const payload: Record<string, unknown> = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type,
      [type]: {
        id: mediaId,
      },
    };

    if (options?.caption && type !== 'audio') {
      payload[type] = {
        ...payload[type],
        caption: options.caption,
      };
    }

    if (options?.filename && type === 'document') {
      payload[type] = {
        ...payload[type],
        filename: options.filename,
      };
    }

    const response = await whatsappApi.post('/messages', payload);

    return {
      messageId: response.data.messages?.[0]?.id,
      status: 'sent',
    };
  });
};

/**
 * Send location message
 */
export const sendLocationMessage = async (
  to: string,
  latitude: number,
  longitude: number,
  options?: {
    name?: string;
    address?: string;
  }
): Promise<{ messageId: string; status: string }> => {
  return withRetry(async () => {
    const payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'location',
      location: {
        latitude,
        longitude,
        ...options,
      },
    };

    const response = await whatsappApi.post('/messages', payload);

    return {
      messageId: response.data.messages?.[0]?.id,
      status: 'sent',
    };
  });
};

// ============================================
// MEDIA HANDLING
// ============================================

/**
 * Upload media to WhatsApp
 */
export const uploadMedia = async (
  mediaBuffer: Buffer,
  mimeType: string
): Promise<{ mediaId: string; url: string }> => {
  return withRetry(async () => {
    const formData = new FormData();
    formData.append('file', mediaBuffer, {
      contentType: mimeType,
      filename: `file.${mimeType.split('/')[1]}`,
    });
    formData.append('messaging_product', 'whatsapp');

    const response = await whatsappApi.post('/media', formData, {
      headers: {
        ...formData.getHeaders(),
      },
    });

    logger.info('Media uploaded to WhatsApp', {
      mediaId: response.data.id,
    });

    return {
      mediaId: response.data.id,
      url: response.data.url,
    };
  });
};

/**
 * Download media from WhatsApp
 */
export const downloadMedia = async (mediaId: string): Promise<Buffer> => {
  return withRetry(async () => {
    // First, get the media URL
    const mediaResponse = await whatsappApi.get(`/${mediaId}`, {
      baseURL: `https://graph.facebook.com/${API_VERSION}`,
    });

    const mediaUrl = mediaResponse.data.url;

    // Download the actual media
    const response = await axios.get(mediaUrl, {
      headers: {
        Authorization: `Bearer ${ACCESS_TOKEN}`,
      },
      responseType: 'arraybuffer',
    });

    return Buffer.from(response.data);
  });
};

/**
 * Delete media from WhatsApp
 */
export const deleteMedia = async (mediaId: string): Promise<void> => {
  await whatsappApi.delete(`/${mediaId}`, {
    baseURL: `https://graph.facebook.com/${API_VERSION}`,
  });

  logger.info(`Media ${mediaId} deleted from WhatsApp`);
};

// ============================================
// SESSION MANAGEMENT
// ============================================

/**
 * Get or create WhatsApp session
 */
export const getOrCreateSession = async (
  tenantId: string,
  phoneNumber: string,
  waId: string,
  profileName?: string
): Promise<WhatsAppSession> => {
  const cacheKey = `whatsapp:session:${tenantId}:${phoneNumber}`;
  
  // Try cache first
  const cached = await cache.get<WhatsAppSession>(cacheKey);
  if (cached) {
    return cached;
  }

  // In production, fetch from database
  // For now, create a new session
  const session: WhatsAppSession = {
    id: `session_${Date.now()}`,
    tenantId,
    phoneNumber,
    waId,
    profileName,
    status: 'active',
    lastInteractionAt: new Date(),
    context: {},
    metadata: {},
  };

  // Cache session
  await cache.set(cacheKey, session, 3600); // 1 hour

  return session;
};

/**
 * Update session context
 */
export const updateSessionContext = async (
  tenantId: string,
  phoneNumber: string,
  context: Record<string, unknown>
): Promise<void> => {
  const cacheKey = `whatsapp:session:${tenantId}:${phoneNumber}`;
  
  const session = await cache.get<WhatsAppSession>(cacheKey);
  if (session) {
    session.context = { ...session.context, ...context };
    session.lastInteractionAt = new Date();
    await cache.set(cacheKey, session, 3600);
  }
};

/**
 * Clear session context
 */
export const clearSessionContext = async (
  tenantId: string,
  phoneNumber: string
): Promise<void> => {
  const cacheKey = `whatsapp:session:${tenantId}:${phoneNumber}`;
  
  const session = await cache.get<WhatsAppSession>(cacheKey);
  if (session) {
    session.context = {};
    await cache.set(cacheKey, session, 3600);
  }
};

// ============================================
// MESSAGE MARKING
// ============================================

/**
 * Mark message as read
 */
export const markMessageAsRead = async (messageId: string): Promise<void> => {
  await whatsappApi.post('/messages', {
    messaging_product: 'whatsapp',
    status: 'read',
    message_id: messageId,
  });

  logger.debug(`Message ${messageId} marked as read`);
};

// ============================================
// BUSINESS PROFILE
// ============================================

/**
 * Get business profile
 */
export const getBusinessProfile = async (): Promise<Record<string, unknown>> => {
  const response = await whatsappApi.get('/whatsapp_business_profile', {
    params: {
      fields: 'about,address,description,email,profile_picture_url,websites,vertical',
    },
  });

  return response.data.data?.[0] || {};
};

/**
 * Update business profile
 */
export const updateBusinessProfile = async (
  profile: Record<string, unknown>
): Promise<void> => {
  await whatsappApi.post('/whatsapp_business_profile', {
    messaging_product: 'whatsapp',
    ...profile,
  });

  logger.info('Business profile updated');
};

// ============================================
// PHONE NUMBERS
// ============================================

/**
 * Get registered phone numbers
 */
export const getPhoneNumbers = async (): Promise<
  Array<{
    id: string;
    display_phone_number: string;
    verified_name: string;
    quality_rating: string;
  }>
> => {
  const response = await axios.get(
    `https://graph.facebook.com/${API_VERSION}/${BUSINESS_ACCOUNT_ID}/phone_numbers`,
    {
      headers: {
        Authorization: `Bearer ${ACCESS_TOKEN}`,
      },
    }
  );

  return response.data.data || [];
};

/**
 * Get phone number quality rating
 */
export const getPhoneNumberQuality = async (): Promise<{
  qualityRating: string;
  verifiedName: string;
}> => {
  const response = await whatsappApi.get('/', {
    params: {
      fields: 'quality_rating,verified_name',
    },
  });

  return {
    qualityRating: response.data.quality_rating,
    verifiedName: response.data.verified_name,
  };
};
