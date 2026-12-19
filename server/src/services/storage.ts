import crypto from 'node:crypto';
import { hasR2Credentials, serverEnv } from '../config/env';

const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_VIDEO_MIME = new Set(['video/mp4', 'video/webm', 'video/quicktime']);

export interface UploadSessionRequest {
  ownerId: string;
  mimeType: string;
  sizeBytes: number;
}

export interface UploadSessionResult {
  uploadId: string;
  storageKey: string;
  signedUrl: string;
  expiresAt: string;
  maxBytes: number;
  chunkSizeBytes: number;
  storageMode: 'r2' | 'local-dev';
}

export function validateUploadMetadata(mimeType: string, sizeBytes: number): { ok: true; kind: 'image' | 'video' } | { ok: false; message: string } {
  const normalized = mimeType.toLowerCase().trim();
  const isImage = ALLOWED_IMAGE_MIME.has(normalized);
  const isVideo = ALLOWED_VIDEO_MIME.has(normalized);

  if (!isImage && !isVideo) {
    return {
      ok: false,
      message: 'Unsupported media type. Allowed: JPEG, PNG, WebP, MP4, WebM, MOV.',
    };
  }

  const maxBytes = isVideo ? serverEnv.MAX_VIDEO_UPLOAD_BYTES : serverEnv.MAX_IMAGE_UPLOAD_BYTES;
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > maxBytes) {
    return {
      ok: false,
      message: `File size exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB limit.`,
    };
  }

  return { ok: true, kind: isVideo ? 'video' : 'image' };
}

export function createUploadSession(req: UploadSessionRequest): UploadSessionResult {
  const uploadId = `upl_${crypto.randomUUID()}`;
  const randomKey = crypto.randomBytes(16).toString('hex');
  // Unpredictable UUID key — never trusts original filenames or exposes PII
  const storageKey = `incoming/${req.ownerId.slice(0, 12)}/${randomKey}`;
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  const signedUrl = hasR2Credentials
    ? `${serverEnv.R2_ENDPOINT}/${serverEnv.R2_BUCKET}/${storageKey}`
    : `http://localhost:${serverEnv.PORT}/api/v1/media/dev-upload/${uploadId}`;

  return {
    uploadId,
    storageKey,
    signedUrl,
    expiresAt,
    maxBytes: req.mimeType.startsWith('video/')
      ? serverEnv.MAX_VIDEO_UPLOAD_BYTES
      : serverEnv.MAX_IMAGE_UPLOAD_BYTES,
    chunkSizeBytes: 512 * 1024,
    storageMode: hasR2Credentials ? 'r2' : 'local-dev',
  };
}
