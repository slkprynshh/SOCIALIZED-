import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { loadDevStoreFile } from '../src/repositories/storePersistence';

describe('STYLIQ Post Studio Backend API & Authorization', () => {
  it('enforces owner-only access on settings, insights, archive, pin, and cover routes', async () => {
    const app = createApp();

    // Aarav owns post_05; Ananya does NOT
    const deniedSettings = await request(app)
      .get('/api/v1/posts/post_05/settings')
      .set('Authorization', 'Bearer mock_session_ananya');
    expect(deniedSettings.status).toBe(403);

    const deniedPatch = await request(app)
      .patch('/api/v1/posts/post_05/settings')
      .set('Authorization', 'Bearer mock_session_ananya')
      .send({ commentsEnabled: false });
    expect(deniedPatch.status).toBe(403);

    const deniedInsights = await request(app)
      .get('/api/v1/posts/post_05/insights')
      .set('Authorization', 'Bearer mock_session_ananya');
    expect(deniedInsights.status).toBe(403);

    const deniedArchive = await request(app)
      .post('/api/v1/posts/post_05/archive')
      .set('Authorization', 'Bearer mock_session_ananya');
    expect(deniedArchive.status).toBe(403);

    const deniedPin = await request(app)
      .put('/api/v1/posts/post_05/pin')
      .set('Authorization', 'Bearer mock_session_ananya');
    expect(deniedPin.status).toBe(403);

    const deniedCover = await request(app)
      .patch('/api/v1/posts/post_05/cover')
      .set('Authorization', 'Bearer mock_session_ananya')
      .send({ coverMediaId: 'med_05b' });
    expect(deniedCover.status).toBe(403);
  });

  it('enforces commentsEnabled=false and masks public counts when showLikeCount/showShareCount are off', async () => {
    const app = createApp();

    const update = await request(app)
      .patch('/api/v1/posts/post_05/settings')
      .set('Authorization', 'Bearer mock_session_aarav')
      .send({ commentsEnabled: false, showLikeCount: false, showShareCount: false });
    expect(update.status).toBe(200);
    expect(update.body.commentsEnabled).toBe(false);
    expect(update.body.reuseEnabled).toBe(false);

    // Ananya cannot comment when comments are disabled
    const blockedComment = await request(app)
      .post('/api/v1/posts/post_05/comments')
      .set('Authorization', 'Bearer mock_session_ananya')
      .send({ body: 'Trying to comment anyway' });
    expect(blockedComment.status).toBe(403);
    expect(blockedComment.body.code).toBe('COMMENTS_DISABLED');

    // Non-owner sees masked aggregate counts (0), owner sees real counts
    const viewerFeed = await request(app)
      .get('/api/v1/feed?limit=10')
      .set('Authorization', 'Bearer mock_session_ananya');
    const postForAnanya = viewerFeed.body.items.find((p: { id: string }) => p.id === 'post_05');
    expect(postForAnanya.counters.likes).toBe(0);
    expect(postForAnanya.counters.shares).toBe(0);

    const ownerInsights = await request(app)
      .get('/api/v1/posts/post_05/insights')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(ownerInsights.status).toBe(200);
    expect(ownerInsights.body.likes).toBe(295);
    expect(ownerInsights.body.uniqueViewers).toBeNull();
    expect(ownerInsights.body.completionRatePct).toBeNull();
  });

  it('hides archived posts from public feeds/search, lists them for owner, and restores cleanly', async () => {
    const app = createApp();

    const archived = await request(app)
      .post('/api/v1/posts/post_05/archive')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(archived.status).toBe(200);
    expect(archived.body.settingsSummary.archivedAt).toBeTruthy();

    const publicFeed = await request(app).get('/api/v1/feed?limit=10');
    expect(publicFeed.body.items.some((p: { id: string }) => p.id === 'post_05')).toBe(false);

    const ownerArchive = await request(app)
      .get('/api/v1/posts/archived')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(ownerArchive.status).toBe(200);
    expect(ownerArchive.body.some((p: { id: string }) => p.id === 'post_05')).toBe(true);

    const otherArchive = await request(app)
      .get('/api/v1/posts/archived')
      .set('Authorization', 'Bearer mock_session_ananya');
    expect(otherArchive.body).toEqual([]);

    const restored = await request(app)
      .post('/api/v1/posts/post_05/restore')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(restored.status).toBe(200);
    expect(restored.body.settingsSummary.archivedAt).toBeNull();

    const feedAfterRestore = await request(app).get('/api/v1/feed?limit=10');
    expect(feedAfterRestore.body.items.some((p: { id: string }) => p.id === 'post_05')).toBe(true);
  });

  it('persists Post Studio settings and pin state across simulated backend restarts', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'styliq-studio-'));
    const storeFile = path.join(tmpDir, 'store.json');

    try {
      const app1 = createApp(undefined, { persistFilePath: storeFile });
      await request(app1)
        .patch('/api/v1/posts/post_05/settings')
        .set('Authorization', 'Bearer mock_session_aarav')
        .send({ commentsEnabled: false, reuseEnabled: true });
      const pinRes = await request(app1)
        .put('/api/v1/posts/post_05/pin')
        .set('Authorization', 'Bearer mock_session_aarav');
      expect(pinRes.status).toBe(200);
      expect(pinRes.body.settingsSummary.pinnedAt).toBeTruthy();

      const reloaded = loadDevStoreFile(storeFile);
      const app2 = createApp(reloaded ?? undefined, { persistFilePath: storeFile });
      const settingsAfterRestart = await request(app2)
        .get('/api/v1/posts/post_05/settings')
        .set('Authorization', 'Bearer mock_session_aarav');
      expect(settingsAfterRestart.status).toBe(200);
      expect(settingsAfterRestart.body.commentsEnabled).toBe(false);
      expect(settingsAfterRestart.body.reuseEnabled).toBe(true);
      expect(settingsAfterRestart.body.pinnedAt).toBeTruthy();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
