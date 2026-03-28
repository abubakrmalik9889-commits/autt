/**
 * Storage Service
 * 
 * Handles file uploads and downloads to S3-compatible storage.
 * Supports AWS S3 and MinIO.
 */

import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { config } from '@config/index';
import { logger } from '@shared/logger';
import { withRetry } from '@shared/errors';

// S3 client configuration
const s3Client = new S3Client({
  region: config.awsRegion,
  credentials: config.awsAccessKeyId
    ? {
        accessKeyId: config.awsAccessKeyId,
        secretAccessKey: config.awsSecretAccessKey!,
      }
    : undefined,
  endpoint: config.s3Endpoint || undefined,
  forcePathStyle: !!config.s3Endpoint,
});

const bucketName = config.awsS3Bucket;

// ============================================
// UPLOAD OPERATIONS
// ============================================

/**
 * Upload buffer to S3
 */
export const uploadToStorage = async (
  key: string,
  buffer: Buffer,
  options?: {
    contentType?: string;
    metadata?: Record<string, string>;
    isPublic?: boolean;
  }
): Promise<string> => {
  return withRetry(async () => {
    const command = new PutObjectCommand({
      Bucket: bucketName,
      Key: key,
      Body: buffer,
      ContentType: options?.contentType || 'application/octet-stream',
      Metadata: options?.metadata,
    });

    await s3Client.send(command);

    const url = options?.isPublic
      ? `https://${bucketName}.s3.${config.awsRegion}.amazonaws.com/${key}`
      : await getSignedUrl(
          s3Client,
          new GetObjectCommand({
            Bucket: bucketName,
            Key: key,
          }),
          { expiresIn: 3600 }
        );

    logger.info(`File uploaded to S3`, { key, size: buffer.length });

    return url;
  }, {
    maxAttempts: 3,
    retryableErrors: ['ECONNRESET', 'ETIMEDOUT'],
  });
};

/**
 * Upload from URL
 */
export const uploadFromUrl = async (
  key: string,
  sourceUrl: string,
  options?: {
    contentType?: string;
    metadata?: Record<string, string>;
  }
): Promise<string> => {
  const response = await fetch(sourceUrl);
  const buffer = Buffer.from(await response.arrayBuffer());

  return uploadToStorage(key, buffer, {
    contentType: options?.contentType || response.headers.get('content-type') || undefined,
    metadata: options?.metadata,
  });
};

// ============================================
// DOWNLOAD OPERATIONS
// ============================================

/**
 * Download file from S3
 */
export const downloadFromStorage = async (key: string): Promise<Buffer> => {
  return withRetry(async () => {
    const command = new GetObjectCommand({
      Bucket: bucketName,
      Key: key,
    });

    const response = await s3Client.send(command);
    const stream = response.Body;

    if (!stream) {
      throw new Error('Empty response body');
    }

    const chunks: Buffer[] = [];
    for await (const chunk of stream as AsyncIterable<Buffer>) {
      chunks.push(chunk);
    }

    return Buffer.concat(chunks);
  }, {
    maxAttempts: 3,
    retryableErrors: ['ECONNRESET', 'ETIMEDOUT'],
  });
};

/**
 * Get signed URL for file access
 */
export const getSignedDownloadUrl = async (
  key: string,
  expiresIn: number = 3600
): Promise<string> => {
  const command = new GetObjectCommand({
    Bucket: bucketName,
    Key: key,
  });

  return getSignedUrl(s3Client, command, { expiresIn });
};

// ============================================
// DELETE OPERATIONS
// ============================================

/**
 * Delete file from S3
 */
export const deleteFromStorage = async (key: string): Promise<void> => {
  const command = new DeleteObjectCommand({
    Bucket: bucketName,
    Key: key,
  });

  await s3Client.send(command);

  logger.info(`File deleted from S3`, { key });
};

// ============================================
// METADATA OPERATIONS
// ============================================

/**
 * Get file metadata
 */
export const getFileMetadata = async (
  key: string
): Promise<{
  contentType?: string;
  contentLength?: number;
  lastModified?: Date;
  metadata?: Record<string, string>;
}> => {
  const command = new HeadObjectCommand({
    Bucket: bucketName,
    Key: key,
  });

  const response = await s3Client.send(command);

  return {
    contentType: response.ContentType,
    contentLength: response.ContentLength,
    lastModified: response.LastModified,
    metadata: response.Metadata as Record<string, string>,
  };
};

/**
 * Check if file exists
 */
export const fileExists = async (key: string): Promise<boolean> => {
  try {
    await getFileMetadata(key);
    return true;
  } catch {
    return false;
  }
};
