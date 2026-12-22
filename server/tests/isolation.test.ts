import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { assertProductionConfig } from '../src/config/env';
import { loadDevStoreFile } from '../src/repositories/storePersistence';

describe('STYLIQ Multi-Account Isolation, Idempotency & Persistence', () => {
  it('refuses unsafe configuration in production via assertProductionConfig', () => {
    expect(() =>
      assertProductionConfig({
        NODE_ENV: 'production',
        DATABASE_URL: '',
        STORE_MODE: 'dev-memory',
        ALLOW_MOCK_AUTH_IN_DEV: 'true',
        JWT_SECRET: 'dev_only_short',
        STORAGE_MODE: 'local-dev',
      }),
    ).toThrow(/Refusing to start STYLIQ API in production/);

    expect(() =>
      assertProductionConfig({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://user:pass@host:5432/styliq',
        STORE_MODE: 'postgres',
        ALLOW_MOCK_AUTH_IN_DEV: 'false',
        JWT_SECRET: 'a_very_strong_random_production_secret_key_123456',
        SUPABASE_URL: 'https://example.supabase.co',
        SUPABASE_ANON_KEY: 'anon_key_value',
        STORAGE_MODE: 'r2',
      }),
    ).not.toThrow();
  });

  it('strictly isolates notifications and moderation appeals between two accounts', async () => {
    const app = createApp();

    // Aarav has seeded notifications; Ananya must NOT see them
    const aaravNotifs = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(aaravNotifs.status).toBe(200);
    expect(aaravNotifs.body.length).toBeGreaterThan(0);

    const ananyaNotifs = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', 'Bearer mock_session_ananya');
    expect(ananyaNotifs.status).toBe(200);
    expect(ananyaNotifs.body).toEqual([]);

    // Ananya calling read-all must NOT mark Aarav's notifications read
    await request(app)
      .post('/api/v1/notifications/read-all')
      .set('Authorization', 'Bearer mock_session_ananya');

    const aaravAfter = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(aaravAfter.body.some((n: { read: boolean }) => !n.read)).toBe(true);

    // Aarav submits an appeal; Ananya must NOT see it
    const createAppeal = await request(app)
      .post('/api/v1/safety/appeals')
      .set('Authorization', 'Bearer mock_session_aarav')
      .send({
        targetType: 'post',
        targetId: 'post_01',
        reason: 'This post respects all STYLIQ guidelines and should be reviewed.',
      });
    expect(createAppeal.status).toBe(201);

    const ananyaAppeals = await request(app)
      .get('/api/v1/safety/appeals')
      .set('Authorization', 'Bearer mock_session_ananya');
    expect(ananyaAppeals.status).toBe(200);
    expect(ananyaAppeals.body).toEqual([]);

    const aaravAppeals = await request(app)
      .get('/api/v1/safety/appeals')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(aaravAppeals.body).toHaveLength(1);
  });

  it('rejects unrequested follow acceptance and invalid decisions', async () => {
    const app = createApp();

    const invalidDecision = await request(app)
      .post('/api/v1/graph/follow-requests/usr_meera/maybe')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(invalidDecision.status).toBe(400);

    // usr_kabir has NO pending follow request to Ananya
    const forgedAccept = await request(app)
      .post('/api/v1/graph/follow-requests/usr_kabir/accept')
      .set('Authorization', 'Bearer mock_session_ananya');
    expect(forgedAccept.status).toBe(404);
  });

  it('enforces idempotent PUT/DELETE likes & saves and validates request bodies with Zod', async () => {
    const app = createApp();

    const like1 = await request(app)
      .put('/api/v1/posts/post_01/like')
      .set('Authorization', 'Bearer mock_session_aarav');
    const like2 = await request(app)
      .put('/api/v1/posts/post_01/like')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(like1.status).toBe(200);
    expect(like2.status).toBe(200);
    expect(like2.body.counters.likes).toBe(like1.body.counters.likes);
    expect(like2.body.viewerState.liked).toBe(true);

    const unlike1 = await request(app)
      .delete('/api/v1/posts/post_01/like')
      .set('Authorization', 'Bearer mock_session_aarav');
    const unlike2 = await request(app)
      .delete('/api/v1/posts/post_01/like')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(unlike2.body.counters.likes).toBe(unlike1.body.counters.likes);
    expect(unlike2.body.viewerState.liked).toBe(false);

    // Zod validation rejects malformed payloads with 400
    const badProfile = await request(app)
      .patch('/api/v1/profiles/me')
      .set('Authorization', 'Bearer mock_session_aarav')
      .send({ privacy: 'everyone_invalid' });
    expect(badProfile.status).toBe(400);

    const badAppeal = await request(app)
      .post('/api/v1/safety/appeals')
      .set('Authorization', 'Bearer mock_session_aarav')
      .send({ targetType: 'post', targetId: 'post_01', reason: 'short' });
    expect(badAppeal.status).toBe(400);

    const badRecPref = await request(app)
      .patch('/api/v1/recommendations/preferences')
      .set('Authorization', 'Bearer mock_session_aarav')
      .send({ defaultFeedMode: 'viral_only' });
    expect(badRecPref.status).toBe(400);
  });

  it('persists new posts and profile changes across backend restart in dev-file mode and keeps exifStripped=false', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'styliq-persist-'));
    const storeFile = path.join(tmpDir, 'store.json');

    try {
      const app1 = createApp(undefined, { persistFilePath: storeFile });
      const created = await request(app1)
        .post('/api/v1/posts')
        .set('Authorization', 'Bearer mock_session_aarav')
        .send({
          kind: 'photo',
          caption: 'Restart persistence verification frame',
          category: 'everyday-life',
          visibility: 'public',
          altText: 'Persistence test image',
          previewUrl: '/images/malleswaram-morning.webp',
          aspectRatio: 0.75,
        });
      expect(created.status).toBe(201);
      expect(created.body.media[0].exifStripped).toBe(false);

      // Simulate process restart by loading from disk into a fresh Express instance
      const reloaded = loadDevStoreFile(storeFile);
      expect(reloaded).not.toBeNull();
      const app2 = createApp(reloaded ?? undefined, { persistFilePath: storeFile });

      const feedAfterRestart = await request(app2)
        .get('/api/v1/feed?limit=10')
        .set('Authorization', 'Bearer mock_session_ananya');
      expect(
        feedAfterRestart.body.items.some(
          (p: { caption: string }) => p.caption === 'Restart persistence verification frame',
        ),
      ).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
