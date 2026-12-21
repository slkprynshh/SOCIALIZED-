import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';

describe('STYLIQ Motion Control Studio Backend API', () => {
  it('returns truthful original audio metadata and enforces reuse permission defaults', async () => {
    const app = createApp();

    const res = await request(app)
      .get('/api/v1/motion/post_03/audio')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(res.status).toBe(200);
    expect(res.body.id).toBe('aud_post_03');
    expect(res.body.title).toContain('Original audio');
    expect(res.body.isOriginalAudio).toBe(true);
    expect(res.body.usagePermitted).toBe(false);
    expect(res.body.savedByViewer).toBe(false);
  });

  it('persists saved audio and enforces strict isolation between two accounts', async () => {
    const app = createApp();

    const saveRes = await request(app)
      .put('/api/v1/me/saved-audio/aud_post_03')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(saveRes.status).toBe(200);
    expect(saveRes.body).toEqual({ audioId: 'aud_post_03', saved: true });

    const aaravSaved = await request(app)
      .get('/api/v1/me/saved-audio')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(aaravSaved.status).toBe(200);
    expect(aaravSaved.body).toHaveLength(1);
    expect(aaravSaved.body[0].id).toBe('aud_post_03');

    const ananyaSaved = await request(app)
      .get('/api/v1/me/saved-audio')
      .set('Authorization', 'Bearer mock_session_ananya');
    expect(ananyaSaved.status).toBe(200);
    expect(ananyaSaved.body).toEqual([]);

    const audioCheck = await request(app)
      .get('/api/v1/motion/post_03/audio')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(audioCheck.body.savedByViewer).toBe(true);

    const removeRes = await request(app)
      .delete('/api/v1/me/saved-audio/aud_post_03')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(removeRes.status).toBe(200);
    expect(removeRes.body).toEqual({ audioId: 'aud_post_03', saved: false });

    const aaravAfter = await request(app)
      .get('/api/v1/me/saved-audio')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(aaravAfter.body).toEqual([]);
  });

  it('persists creative references and rejects private/inaccessible posts with 404', async () => {
    const app = createApp();

    // Private followers-only post_04 from Kabir is inaccessible to Ananya (who does not follow Kabir)
    const denied = await request(app)
      .put('/api/v1/me/creative-references/post_04')
      .set('Authorization', 'Bearer mock_session_ananya');
    expect(denied.status).toBe(404);

    // Public post_03 can be saved as reference by Aarav, isolated from Ananya
    const saveRef = await request(app)
      .put('/api/v1/me/creative-references/post_03')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(saveRef.status).toBe(200);
    expect(saveRef.body).toEqual({ postId: 'post_03', saved: true });

    const aaravRefs = await request(app)
      .get('/api/v1/me/creative-references')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(aaravRefs.status).toBe(200);
    expect(aaravRefs.body.some((p: { id: string }) => p.id === 'post_03')).toBe(true);

    const ananyaRefs = await request(app)
      .get('/api/v1/me/creative-references')
      .set('Authorization', 'Bearer mock_session_ananya');
    expect(ananyaRefs.body).toEqual([]);

    const rmRef = await request(app)
      .delete('/api/v1/me/creative-references/post_03')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(rmRef.status).toBe(200);
    expect(rmRef.body).toEqual({ postId: 'post_03', saved: false });
  });

  it('validates and persists playback preferences with strict schema enforcement', async () => {
    const app = createApp();

    const defaults = await request(app)
      .get('/api/v1/me/playback-preferences')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(defaults.status).toBe(200);
    expect(defaults.body).toEqual({ speed: 1, loop: true, quality: 'auto' });

    const invalid = await request(app)
      .patch('/api/v1/me/playback-preferences')
      .set('Authorization', 'Bearer mock_session_aarav')
      .send({ speed: 3, extra: true });
    expect(invalid.status).toBe(400);

    const updated = await request(app)
      .patch('/api/v1/me/playback-preferences')
      .set('Authorization', 'Bearer mock_session_aarav')
      .send({ speed: 1.5, loop: false, quality: 'data-saver' });
    expect(updated.status).toBe(200);
    expect(updated.body).toEqual({ speed: 1.5, loop: false, quality: 'data-saver' });

    const reloaded = await request(app)
      .get('/api/v1/me/playback-preferences')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(reloaded.body).toEqual({ speed: 1.5, loop: false, quality: 'data-saver' });

    // Ananya's preferences remain isolated at defaults
    const ananyaPrefs = await request(app)
      .get('/api/v1/me/playback-preferences')
      .set('Authorization', 'Bearer mock_session_ananya');
    expect(ananyaPrefs.body).toEqual({ speed: 1, loop: true, quality: 'auto' });
  });

  it('accepts Interested recommendation feedback (more_like_this) and supports Undo', async () => {
    const app = createApp();

    const interested = await request(app)
      .post('/api/v1/posts/post_03/recommendation-feedback')
      .set('Authorization', 'Bearer mock_session_aarav')
      .send({ type: 'more_like_this' });
    expect(interested.status).toBe(201);

    const feed = await request(app)
      .get('/api/v1/feed?limit=10')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(feed.status).toBe(200);
    expect(feed.body.items.some((p: { id: string }) => p.id === 'post_03')).toBe(true);

    const undo = await request(app)
      .delete('/api/v1/posts/post_03/recommendation-feedback')
      .set('Authorization', 'Bearer mock_session_aarav');
    expect(undo.status).toBe(204);
  });
});
