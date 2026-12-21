import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';

describe('STYLIQ Feed Controls & User Trust Backend API', () => {
  it('applies Not interested feedback, returns truthful recommendation reason, and supports Undo', async () => {
    const app = createApp();

    const reason = await request(app)
      .get('/api/v1/posts/post_01/recommendation-reason')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(reason.status).toBe(200);
    expect(reason.body.label).toContain('@ananya_rao');

    const fb = await request(app)
      .post('/api/v1/posts/post_01/recommendation-feedback')
      .set('Authorization', 'Bearer mock_session_aarav')
      .send({ type: 'not_interested', reason: 'not_relevant' });
    expect(fb.status).toBe(201);

    const afterHide = await request(app)
      .get('/api/v1/feed?limit=10')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(afterHide.body.items.some((p: { id: string }) => p.id === 'post_01')).toBe(false);

    const undo = await request(app)
      .delete('/api/v1/posts/post_01/recommendation-feedback')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(undo.status).toBe(204);

    const afterUndo = await request(app)
      .get('/api/v1/feed?limit=10')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(afterUndo.body.items.some((p: { id: string }) => p.id === 'post_01')).toBe(true);
  });

  it('enforces scoped muting, idempotent blocking, and preserves reporter isolation on GET /me/reports', async () => {
    const app = createApp();

    // Mute only Motion videos from Ananya -> photo post_01 stays visible, motion post_03 is hidden
    const muteRes = await request(app)
      .put('/api/v1/users/usr_ananya/mute')
      .set('Authorization', 'Bearer mock_session_aarav')
      .send({ scope: 'motion' });
    expect(muteRes.status).toBe(200);

    const motionFeed = await request(app)
      .get('/api/v1/feed/motion')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(motionFeed.body.some((p: { author: { id: string } }) => p.author.id === 'usr_ananya')).toBe(false);

    const homeFeed = await request(app)
      .get('/api/v1/feed?limit=10')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(homeFeed.body.items.some((p: { id: string }) => p.id === 'post_01')).toBe(true);

    // Block Meera -> Meera's posts disappear across feeds
    const blockRes = await request(app)
      .put('/api/v1/users/usr_meera/block')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(blockRes.status).toBe(200);
    expect(blockRes.body.blocked).toBe(true);

    const feedAfterBlock = await request(app)
      .get('/api/v1/feed?limit=10')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(feedAfterBlock.body.items.some((p: { author: { id: string } }) => p.author.id === 'usr_meera')).toBe(false);

    // Report privacy isolation: Aarav sees his report, Ananya does NOT
    const createReport = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', 'Bearer mock_session_aarav')
      .send({
        targetType: 'post',
        targetId: 'post_02',
        reason: 'spam_or_manipulation',
        details: 'Repeated commercial link',
      });
    expect(createReport.status).toBe(201);
    expect(createReport.body.status).toBe('submitted');

    const aaravReports = await request(app)
      .get('/api/v1/me/reports')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(aaravReports.body).toHaveLength(1);

    const ananyaReports = await request(app)
      .get('/api/v1/me/reports')
      .set('Authorization', 'Bearer mock_session_ananya');
    expect(ananyaReports.body).toEqual([]);
  });

  it('enforces download and remix authorization based on creator permissions', async () => {
    const app = createApp();

    // Remix disabled by default on post_01
    const remixDenied = await request(app)
      .post('/api/v1/posts/post_01/remix-authorization')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(remixDenied.status).toBe(403);
    expect(remixDenied.body.code).toBe('REMIX_DISABLED');

    // Download restricted for followers-only private account post_04
    const dlDenied = await request(app)
      .post('/api/v1/posts/post_04/download-authorization')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(dlDenied.status).toBe(403);
    expect(dlDenied.body.code).toBe('DOWNLOAD_RESTRICTED');

    // Download authorized for public post_01
    const dlOk = await request(app)
      .post('/api/v1/posts/post_01/download-authorization')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(dlOk.status).toBe(200);
    expect(dlOk.body.authorized).toBe(true);
  });
});
