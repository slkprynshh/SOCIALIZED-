import crypto from 'node:crypto';
import { serverEnv } from '../config/env';

const ALLOWED_PHOTO_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_VIDEO_MIME = new Set(['video/mp4', 'video/webm', 'video/quicktime']);

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export interface CloudinarySignedUploadParams {
  uploadUrl: string;
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
  publicId: string;
  resourceType: 'image' | 'video';
  type: 'upload' | 'authenticated';
  allowedFormats: string;
  overwrite: false;
}

function resolveCloudinaryConfig(override?: Partial<CloudinaryConfig>): CloudinaryConfig | null {
  const cloudName = (override?.cloudName ?? serverEnv.CLOUDINARY_CLOUD_NAME).trim();
  const apiKey = (override?.apiKey ?? serverEnv.CLOUDINARY_API_KEY).trim();
  const apiSecret = (override?.apiSecret ?? serverEnv.CLOUDINARY_API_SECRET).trim();
  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret };
}

export function validateCloudinaryMediaInput(
  mimeType: string,
  sizeBytes: number,
): { ok: true; resourceType: 'image' | 'video' } | { ok: false; message: string } {
  const normalized = mimeType.toLowerCase().trim();
  const isImage = ALLOWED_PHOTO_MIME.has(normalized);
  const isVideo = ALLOWED_VIDEO_MIME.has(normalized);
  if (!isImage && !isVideo) {
    return {
      ok: false,
      message: 'Unsupported media type. Allowed: JPEG, PNG, WebP, MP4, WebM, MOV.',
    };
  }
  const maxBytes = isVideo ? serverEnv.MAX_VIDEO_UPLOAD_BYTES : serverEnv.MAX_IMAGE_UPLOAD_BYTES;
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    return {
      ok: false,
      message: `Media size must be between 1 byte and ${maxMb} MB.`,
    };
  }
  return { ok: true, resourceType: isVideo ? 'video' : 'image' };
}

export function validateCloudinaryPhotoInput(
  mimeType: string,
  sizeBytes: number,
): { ok: true } | { ok: false; message: string } {
  const check = validateCloudinaryMediaInput(mimeType, sizeBytes);
  if (!check.ok) return check;
  if (check.resourceType !== 'image') {
    return {
      ok: false,
      message: 'Photo endpoint accepts images only (JPEG, PNG, WebP).',
    };
  }
  return { ok: true };
}

/**
 * Generates server-signed Cloudinary upload parameters per Cloudinary's Upload API spec.
 * - Authentic media rule: NEVER applies beauty filters, skin-tone changes, or face/body edits.
 * - Privacy rule: non-public posts use type="authenticated" so delivery requires signed URLs.
 * - Scope rule: folder is strictly scoped to the authenticated owner's ID.
 */
export function createCloudinarySignedUpload(
  params: {
    ownerId: string;
    mimeType: string;
    sizeBytes: number;
    visibility: 'public' | 'followers' | 'private';
    nowSec?: number;
  },
  configOverride?: Partial<CloudinaryConfig>,
): CloudinarySignedUploadParams | null {
  const config = resolveCloudinaryConfig(configOverride);
  if (!config) return null;

  const check = validateCloudinaryMediaInput(params.mimeType, params.sizeBytes);
  if (!check.ok) {
    throw new Error(check.message);
  }

  const resourceType = check.resourceType;
  const safeOwner = params.ownerId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'user';
  const folder = `styliq/users/${safeOwner}`;
  const publicId = `${resourceType === 'video' ? 'vid' : 'img'}_${crypto.randomBytes(12).toString('hex')}`;
  const timestamp = params.nowSec ?? Math.floor(Date.now() / 1000);
  const type: 'upload' | 'authenticated' =
    params.visibility === 'public' ? 'upload' : 'authenticated';
  const allowedFormats = resourceType === 'video' ? 'mp4,webm,mov' : 'jpg,jpeg,png,webp';

  // Cloudinary signature expects alphabetically sorted key=value pairs joined by "&" + apiSecret
  const toSign = [
    `allowed_formats=${allowedFormats}`,
    `folder=${folder}`,
    `public_id=${publicId}`,
    `timestamp=${timestamp}`,
    `type=${type}`,
  ].join('&');

  const signature = crypto
    .createHash('sha1')
    .update(`${toSign}${config.apiSecret}`)
    .digest('hex');

  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudName)}/${resourceType}/upload`,
    cloudName: config.cloudName,
    apiKey: config.apiKey,
    timestamp,
    signature,
    folder,
    publicId,
    resourceType,
    type,
    allowedFormats,
    overwrite: false,
  };
}

/**
 * Builds an authentic Cloudinary delivery URL (format/quality auto only — zero filters/retouching).
 * Uses signed delivery token (s--...--) when type="authenticated" to protect private posts.
 */
export function buildCloudinaryDeliveryUrl(
  publicId: string,
  options: {
    format?: string;
    authenticated?: boolean;
    maxWidth?: number;
  } = {},
  configOverride?: Partial<CloudinaryConfig>,
): string | null {
  const config = resolveCloudinaryConfig(configOverride);
  if (!config) return null;

  const safeId = publicId.replace(/^\/+/, '');
  const parts: string[] = ['f_auto', 'q_auto'];
  if (options.maxWidth && Number.isFinite(options.maxWidth) && options.maxWidth > 0) {
    parts.push(`c_limit,w_${Math.round(options.maxWidth)}`);
  }
  const transform = parts.join(',');
  const deliveryType = options.authenticated ? 'authenticated' : 'upload';
  const ext = options.format ? `.${options.format.replace(/[^a-zA-Z0-9]/g, '')}` : '';
  const pathToSign = `${transform}/${safeId}${ext}`;

  if (options.authenticated) {
    const sig = crypto
      .createHash('sha1')
      .update(`${pathToSign}${config.apiSecret}`)
      .digest('base64url')
      .slice(0, 8);
    return `https://res.cloudinary.com/${encodeURIComponent(config.cloudName)}/image/${deliveryType}/s--${sig}--/${pathToSign}`;
  }

  return `https://res.cloudinary.com/${encodeURIComponent(config.cloudName)}/image/${deliveryType}/${pathToSign}`;
}
