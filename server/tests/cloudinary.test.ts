import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import {
  buildCloudinaryDeliveryUrl,
  createCloudinarySignedUpload,
  validateCloudinaryMediaInput,
  validateCloudinaryPhotoInput,
} from '../src/services/cloudinary';

describe('Cloudinary Authentic Photo Service & Root API Status', () => {
  it('returns clean JSON status on GET / instead of Cannot GET /', async () => {
    const app = createApp();
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.body.service).toBe('styliq-api');
    expect(res.body.phase6MonetizationLocked).toBe(true);
    expect(res.body.endpoints.health).toBe('/api/v1/health');
    expect(res.body.endpoints.docs).toBe('/api/v1/docs');
  });

  it('reports honest photo (cloudinary) and video (r2) provider status on /api/v1/ready', async () => {
    const app = createApp();
    const res = await request(app).get('/api/v1/ready');
    expect(res.status).toBe(200);
    expect(res.body.storage.photos).toBeDefined();
    expect(res.body.storage.videos).toBeDefined();
  });

  it('validates photo vs video MIME types and size limits for Cloudinary', () => {
    expect(validateCloudinaryPhotoInput('video/mp4', 1024).ok).toBe(false);
    expect(validateCloudinaryPhotoInput('image/jpeg', 25 * 1024 * 1024).ok).toBe(false);
    expect(validateCloudinaryPhotoInput('image/jpeg', 500_000).ok).toBe(true);
    expect(validateCloudinaryPhotoInput('image/webp', 500_000).ok).toBe(true);
    expect(validateCloudinaryMediaInput('video/mp4', 25 * 1024 * 1024)).toEqual({
      ok: true,
      resourceType: 'video',
    });
  });

  it('signs authentic video uploads to /video/upload when requested', () => {
    const signedVid = createCloudinarySignedUpload(
      {
        ownerId: 'usr_aarav',
        mimeType: 'video/mp4',
        sizeBytes: 12_000_000,
        visibility: 'public',
        nowSec: 1700000000,
      },
      {
        cloudName: 'demo-cloud',
        apiKey: 'demo-key',
        apiSecret: 'demo-secret',
      },
    );
    expect(signedVid).not.toBeNull();
    expect(signedVid!.resourceType).toBe('video');
    expect(signedVid!.uploadUrl).toBe('https://api.cloudinary.com/v1_1/demo-cloud/video/upload');
    expect(signedVid!.allowedFormats).toBe('mp4,webm,mov');
  });

  it('signs authentic upload params scoped to owner with authenticated delivery for private posts', () => {
    const signed = createCloudinarySignedUpload(
      {
        ownerId: 'usr_aarav',
        mimeType: 'image/jpeg',
        sizeBytes: 200_000,
        visibility: 'followers',
        nowSec: 1700000000,
      },
      {
        cloudName: 'demo-cloud',
        apiKey: 'demo-key',
        apiSecret: 'demo-secret',
      },
    );
    expect(signed).not.toBeNull();
    expect(signed!.folder).toBe('styliq/users/usr_aarav');
    expect(signed!.type).toBe('authenticated');
    expect(signed!.signature).toMatch(/^[a-f0-9]{40}$/);
    expect(signed!.uploadUrl).toBe('https://api.cloudinary.com/v1_1/demo-cloud/image/upload');

    const privateUrl = buildCloudinaryDeliveryUrl(
      signed!.publicId,
      { authenticated: true, maxWidth: 1080, format: 'webp' },
      { cloudName: 'demo-cloud', apiKey: 'demo-key', apiSecret: 'demo-secret' },
    );
    expect(privateUrl).toContain('/image/authenticated/s--');
    expect(privateUrl).toContain('f_auto,q_auto,c_limit,w_1080');
    expect(privateUrl).not.toContain('e_improve');
    expect(privateUrl).not.toContain('e_beautify');
  });

  it('returns 401 unauthenticated and 503 STORAGE_NOT_CONFIGURED honestly when Cloudinary env is unset', async () => {
    const app = createApp();

    const unauth = await request(app)
      .post('/api/v1/media/cloudinary-signature')
      .send({ mimeType: 'image/jpeg', sizeBytes: 10000, visibility: 'public' });
    expect(unauth.status).toBe(401);

    const unconf = await request(app)
      .post('/api/v1/media/cloudinary-signature')
      .set('Authorization', 'Bearer mock_session_aarav')
      .send({ mimeType: 'image/jpeg', sizeBytes: 10000, visibility: 'public' });
    expect(unconf.status).toBe(503);
    expect(unconf.body.code).toBe('STORAGE_NOT_CONFIGURED');
  });
});
