import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { createInitialServerStore } from '../src/store';

describe('STYLIQ Backend Security & Adversarial Tests', () => {
  it('exposes readiness probe, OpenAPI docs, and X-Request-Id header', async () => {
    const app = createApp();
    const ready = await request(app).get('/api/v1/ready');
    expect(ready.status).toBe(200);
    expect(ready.headers['x-request-id']).toBeTruthy();
    expect(ready.body.phase6MonetizationLocked).toBe(true);

    const docs = await request(app).get('/api/v1/docs');
    expect(docs.status).toBe(200);
    expect(docs.body.openapi).toBe('3.1.0');
    expect(docs.body.paths['/creator-ledger/*']).toBeDefined();
  });

  it('verifies hashed passwords, issues JWTs, rejects wrong passwords and forged tokens, and revokes on logout', async () => {
    const app = createApp();

    const wrongPw = await request(app).post('/api/v1/auth/sign-in').send({
      identifier: 'aarav_mehta',
      password: 'wrong_password_123',
    });
    expect(wrongPw.status).toBe(401);
    expect(wrongPw.body.code).toBe('INVALID_CREDENTIALS');

    const okLogin = await request(app).post('/api/v1/auth/sign-in').send({
      identifier: 'aarav_mehta',
      password: 'password123',
    });
    expect(okLogin.status).toBe(200);
    expect(String(okLogin.body.token)).toMatch(/^eyJ/);

    const token = okLogin.body.token as string;
    const meOk = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meOk.status).toBe(200);
    expect(meOk.body.username).toBe('aarav_mehta');

    // Forged token must fail auth on protected routes
    const forged = await request(app)
      .post('/api/v1/recommendations/reset')
      .set('Authorization', 'Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c3JfYWFyYXYifQ.fake');
    expect(forged.status).toBe(401);

    // Logout revokes JWT
    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${token}`);
    expect(logoutRes.status).toBe(204);

    const afterLogout = await request(app)
      .post('/api/v1/recommendations/reset')
      .set('Authorization', `Bearer ${token}`);
    expect(afterLogout.status).toBe(401);
  });

  it('enforces admin RBAC and prevents cross-user IDOR post deletion', async () => {
    const app = createApp();

    // Regular user denied on admin moderation queue
    const userLogin = await request(app).post('/api/v1/auth/sign-in').send({
      identifier: 'aarav_mehta',
      password: 'password123',
    });
    const userDenied = await request(app)
      .get('/api/v1/admin/moderation/reports')
      .set('Authorization', `Bearer ${userLogin.body.token}`);
    expect(userDenied.status).toBe(403);

    // Moderator allowed
    const modLogin = await request(app).post('/api/v1/auth/sign-in').send({
      identifier: 'meera_joshi',
      password: 'password123',
    });
    const modOk = await request(app)
      .get('/api/v1/admin/moderation/reports')
      .set('Authorization', `Bearer ${modLogin.body.token}`);
    expect(modOk.status).toBe(200);

    // Aarav cannot delete Ananya's post (post_01)
    const idorDelete = await request(app)
      .delete('/api/v1/posts/post_01')
      .set('Authorization', `Bearer ${userLogin.body.token}`);
    expect(idorDelete.status).toBe(403);
  });

  it('validates media upload MIME types, size caps, and ownership on completion', async () => {
    const app = createApp();

    const badMime = await request(app)
      .post('/api/v1/media/signed-upload')
      .set('Authorization', 'Bearer mock_session_aarav')
      .send({ filename: 'evil.exe', mimeType: 'application/x-msdownload', sizeBytes: 1024 });
    expect(badMime.status).toBe(400);
    expect(badMime.body.code).toBe('INVALID_MEDIA');

    const tooBig = await request(app)
      .post('/api/v1/media/signed-upload')
      .set('Authorization', 'Bearer mock_session_aarav')
      .send({ filename: 'huge.jpg', mimeType: 'image/jpeg', sizeBytes: 25 * 1024 * 1024 });
    expect(tooBig.status).toBe(400);

    const valid = await request(app)
      .post('/api/v1/media/signed-upload')
      .set('Authorization', 'Bearer mock_session_aarav')
      .send({ filename: 'photo.jpg', mimeType: 'image/jpeg', sizeBytes: 500_000 });
    expect(valid.status).toBe(200);
    expect(valid.body.storageKey).toMatch(/^incoming\//);

    // Another user cannot complete Aarav's upload session
    const crossUserComplete = await request(app)
      .post(`/api/v1/media/uploads/${valid.body.uploadId}/complete`)
      .set('Authorization', 'Bearer mock_session_ananya');
    expect(crossUserComplete.status).toBe(404);

    // Owner completes upload session — stays safely pending/processing until worker scans
    const ownerComplete = await request(app)
      .post(`/api/v1/media/uploads/${valid.body.uploadId}/complete`)
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(ownerComplete.status).toBe(200);
    expect(ownerComplete.body.status).toBe('processing');
    expect(ownerComplete.body.exifStripped).toBe(false);
    expect(ownerComplete.body.scanStatus).toBe('pending');
  });

  it('enforces strict CORS origin allowlist and handles preflight OPTIONS', async () => {
    const app = createApp();

    const allowed = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'http://localhost:5174');
    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5174');

    const preflight = await request(app)
      .options('/api/v1/profiles/me')
      .set('Origin', 'http://localhost:5174')
      .set('Access-Control-Request-Method', 'PATCH')
      .set('Access-Control-Request-Headers', 'Authorization,Content-Type');
    expect([200, 204]).toContain(preflight.status);
    expect(preflight.headers['access-control-allow-origin']).toBe('http://localhost:5174');

    const blocked = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'https://evil.example.com');
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('CORS_ORIGIN_DENIED');
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('rejects mass-assignment fields via .strict() Zod validation and validates feed query params', async () => {
    const app = createApp();

    const roleEscalation = await request(app)
      .patch('/api/v1/profiles/me')
      .set('Authorization', 'Bearer mock_session_aarav')
      .send({ displayName: 'Aarav', role: 'admin' });
    expect(roleEscalation.status).toBe(400);

    const ageSpoof = await request(app)
      .patch('/api/v1/profiles/me')
      .set('Authorization', 'Bearer mock_session_aarav')
      .send({ ageVerificationStatus: 'verified_18_plus' });
    expect(ageSpoof.status).toBe(400);

    const extraSignUp = await request(app).post('/api/v1/auth/sign-up').send({
      contact: 'new@example.in',
      password: 'password123',
      dateOfBirth: '1998-06-10',
      ageAssuranceMethod: 'digilocker_token',
      dpdpConsent: true,
      role: 'admin',
    });
    expect(extraSignUp.status).toBe(400);

    const badCursor = await request(app).get('/api/v1/feed?cursor=abc');
    expect(badCursor.status).toBe(400);
    expect(badCursor.body.code).toBe('INVALID_QUERY');

    const badLimit = await request(app).get('/api/v1/feed?limit=999');
    expect(badLimit.status).toBe(400);
    expect(badLimit.body.code).toBe('INVALID_QUERY');
  });

  it('blocks suspended accounts on sign-in and protected mutations via requireActiveAccount', async () => {
    const store = createInitialServerStore();
    store.accountStatusByUser['usr_aarav'] = 'suspended';
    const app = createApp(store);

    const signInBlocked = await request(app).post('/api/v1/auth/sign-in').send({
      identifier: 'aarav_mehta',
      password: 'password123',
    });
    expect(signInBlocked.status).toBe(403);
    expect(signInBlocked.body.code).toBe('ACCOUNT_RESTRICTED');

    const mutationBlocked = await request(app)
      .patch('/api/v1/profiles/me')
      .set('Authorization', 'Bearer mock_session_aarav')
      .send({ bio: 'Should not succeed' });
    expect(mutationBlocked.status).toBe(403);
    expect(mutationBlocked.body.code).toBe('ACCOUNT_RESTRICTED');

    const postBlocked = await request(app)
      .post('/api/v1/posts/post_01/like')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(postBlocked.status).toBe(403);
    expect(postBlocked.body.code).toBe('ACCOUNT_RESTRICTED');
  });

  it('returns honest insufficient_data creator insights without fabricated metrics', async () => {
    const app = createApp();
    const res = await request(app)
      .get('/api/v1/analytics/creator-insights')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(res.status).toBe(200);
    expect(res.body.avgWatchCompletionPct).toBeNull();
    expect(res.body.followerGrowthNet).toBeNull();
    expect(res.body.dataStatus).toBe('insufficient_data');
  });

  it('enforces category rate limiting and returns 429 RATE_LIMITED when exceeded', async () => {
    const app = createApp();
    let lastStatus = 0;
    let lastCode = '';

    for (let i = 0; i < 16; i += 1) {
      const res = await request(app)
        .post('/api/v1/safety/reports')
        .set('Authorization', 'Bearer mock_session_aarav')
        .send({
          targetType: 'post',
          targetId: 'post_01',
          reason: 'spam',
          details: `Rate limit check ${i}`,
        });
      lastStatus = res.status;
      lastCode = res.body.code ?? '';
    }

    expect(lastStatus).toBe(429);
    expect(lastCode).toBe('RATE_LIMITED');
  });

  it('allows owner to recategorize own post and rejects cross-user PATCH /posts/:postId with 403', async () => {
    const app = createApp();

    // Aarav owns post_05 -> allowed to move to places
    const ownerOk = await request(app)
      .patch('/api/v1/posts/post_05')
      .set('Authorization', 'Bearer mock_session_aarav')
      .send({ pillar: 'places', category: 'places-travel' });
    expect(ownerOk.status).toBe(200);
    expect(ownerOk.body.pillar).toBe('places');

    // Ananya cannot recategorize Aarav's post
    const crossUserDenied = await request(app)
      .patch('/api/v1/posts/post_05')
      .set('Authorization', 'Bearer mock_session_ananya')
      .send({ pillar: 'life' });
    expect(crossUserDenied.status).toBe(403);
  });
});
