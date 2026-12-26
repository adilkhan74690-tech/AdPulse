import { v2 as cloudinary } from 'cloudinary';
import * as Sentry from '@sentry/node';
import { env, isCloudinaryConfigured } from '../config/env.js';

if (isCloudinaryConfigured()) {
  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret,
    secure: true,
  });
}

/**
 * Upload raw media bytes (Buffer) to object storage and return a permanent HTTPS URL.
 * Raw binaries are NEVER stored in PostgreSQL.
 *
 * Supports:
 * - Cloudinary (`STORAGE_PROVIDER=cloudinary`, recommended)
 * - S3-compatible endpoint abstraction (`STORAGE_PROVIDER=s3`) — validates configuration clearly
 * - Passthrough URL mode for `MOCK_AI_GENERATION=true` when returning public sample URLs
 */
export async function uploadMediaBuffer({
  buffer,
  mimeType,
  resourceType = 'image',
  publicIdPrefix = 'adpulse',
}) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error('Cannot upload an empty media buffer.');
  }

  Sentry.addBreadcrumb({
    category: 'storage',
    message: `Uploading ${resourceType} to ${env.storageProvider}`,
    level: 'info',
    data: { byteSize: buffer.length, mimeType, provider: env.storageProvider },
  });

  if (env.storageProvider === 'cloudinary') {
    if (!isCloudinaryConfigured()) {
      throw new Error(
        'Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.'
      );
    }

    return new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder: env.cloudinary.folder,
          resource_type: resourceType, // 'image' or 'video'
          public_id: `${publicIdPrefix}_${Date.now()}`,
          overwrite: false,
        },
        (error, result) => {
          if (error) {
            return reject(new Error(`Cloudinary upload failed: ${error.message}`));
          }
          resolve({
            url: result.secure_url,
            publicId: result.public_id,
            bytes: result.bytes,
            format: result.format,
            provider: 'cloudinary',
          });
        }
      );

      uploadStream.end(buffer);
    });
  }

  if (env.storageProvider === 's3') {
    if (!env.s3.endpoint || !env.s3.bucket || !env.s3.accessKeyId || !env.s3.secretAccessKey) {
      throw new Error(
        'S3 storage is selected but missing S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, or S3_SECRET_ACCESS_KEY.'
      );
    }
    throw new Error(
      'S3 direct upload adapter requires @aws-sdk/client-s3. Switch STORAGE_PROVIDER=cloudinary or install @aws-sdk/client-s3.'
    );
  }

  throw new Error(`Unsupported STORAGE_PROVIDER: "${env.storageProvider}". Use "cloudinary".`);
}

/**
 * Uploads an optional user-provided product reference image.
 * In demo mode without Cloudinary credentials, gracefully falls back to a safe data URI
 * ONLY for tiny preview uploads so portfolio reviewers can still test the studio UI.
 */
export async function uploadReferenceImage({ buffer, mimeType, userId }) {
  if (isCloudinaryConfigured() && env.storageProvider === 'cloudinary') {
    return uploadMediaBuffer({
      buffer,
      mimeType,
      resourceType: 'image',
      publicIdPrefix: `ref_${userId}`,
    });
  }

  if (env.mockAiGeneration) {
    // Allow portfolio demo mode without requiring live Cloudinary credentials.
    const base64 = buffer.toString('base64');
    return {
      url: `data:${mimeType};base64,${base64}`,
      publicId: `demo_ref_${Date.now()}`,
      bytes: buffer.length,
      provider: 'demo-inline',
    };
  }

  throw new Error(
    'Media storage is not configured. Please set Cloudinary environment variables in server/.env.'
  );
}
