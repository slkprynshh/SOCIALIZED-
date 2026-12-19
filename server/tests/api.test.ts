import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';

describe('Project X Express API & Security Contracts', () => {
  it('returns health status with security headers and response timing', async () => {
    const app = createApp();
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.phase6MonetizationLocked).toBe(true);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['x-response-time-ms']).toBeDefined();
  });

  it('enforces 18+ age verification on sign-up and rejects minors with 403', async () => {
    const app = createApp();
    const minorRes = await request(app).post('/api/v1/auth/sign-up').send({
      contact: 'minor@example.in',
      password: 'password123',
      dateOfBirth: '2012-01-15',
      ageAssuranceMethod: 'digilocker_token',
      dpdpConsent: true,
    });
    expect(minorRes.status).toBe(403);

    const adultRes = await request(app).post('/api/v1/auth/sign-up').send({
      contact: 'adult@example.in',
      password: 'password123',
      dateOfBirth: '1998-06-10',
      ageAssuranceMethod: 'digilocker_token',
      dpdpConsent: true,
    });
    expect(adultRes.status).toBe(201);
    expect(adultRes.body.user.ageVerificationStatus).toBe('verified_18_plus');
    expect(adultRes.body.token).toBeTruthy();
  });

  it('enforces can_view across feed, search, profile, and comments when blocking or private', async () => {
    const app = createApp();
    // Unauthenticated viewer cannot see Kabir's private account post (post_04)
    const anonFeed = await request(app).get('/api/v1/feed?limit=10');
    expect(anonFeed.status).toBe(200);
    expect(anonFeed.body.items.some((p: { id: string }) => p.id === 'post_04')).toBe(false);

    // Unauthenticated viewer gets 404 on private post comments
    const anonComments = await request(app).get('/api/v1/posts/post_04/comments');
    expect(anonComments.status).toBe(404);

    // Aarav blocks Ananya -> Ananya's posts disappear from feed & explore search
    const blockRes = await request(app)
      .post('/api/v1/graph/block/usr_ananya')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(blockRes.status).toBe(200);
    expect(blockRes.body).toBe(true);

    const feedAfterBlock = await request(app)
      .get('/api/v1/feed?limit=10')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(
      feedAfterBlock.body.items.some((p: { author: { id: string } }) => p.author.id === 'usr_ananya'),
    ).toBe(false);

    const searchAfterBlock = await request(app)
      .get('/api/v1/explore/search?q=Malleswaram')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(searchAfterBlock.body.posts.length).toBe(0);
  });

  it('supports cursor pagination on feeds and server-authoritative likes', async () => {
    const app = createApp();
    const page1 = await request(app)
      .get('/api/v1/feed?limit=2')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(page1.status).toBe(200);
    expect(page1.body.items).toHaveLength(2);
    expect(page1.body.hasMore).toBe(true);
    expect(page1.body.nextCursor).toBe('2');

    const page2 = await request(app)
      .get(`/api/v1/feed?limit=2&cursor=${page1.body.nextCursor}`)
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(page2.status).toBe(200);
    expect(page2.body.items.length).toBeGreaterThan(0);

    const likeRes = await request(app)
      .post('/api/v1/posts/post_01/like')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(likeRes.status).toBe(200);
    expect(likeRes.body.viewerState.liked).toBe(true);
  });

  it('locks Phase 6 creator-ledger endpoints with 403 and supports DPDP export & delete', async () => {
    const app = createApp();
    const lockedRes = await request(app)
      .post('/api/v1/creator-ledger/payouts')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(lockedRes.status).toBe(403);
    expect(lockedRes.body.code).toBe('PHASE_6_LOCKED');

    const exportRes = await request(app)
      .post('/api/v1/compliance/export')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(exportRes.status).toBe(200);
    expect(String(exportRes.body)).toContain('DPDP Act Personal Data Export');

    const deleteRes = await request(app)
      .delete('/api/v1/compliance/account')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(deleteRes.status).toBe(204);
  });
});
