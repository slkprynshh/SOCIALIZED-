import express from 'express';
import cors from 'cors';
import { z } from 'zod';
import {
  InterestCategorySchema,
  OnboardingProfileSchema,
  ReportReasonSchema,
  SignInSchema,
  SignUpSchema,
  type PostItem,
} from '../../src/contracts/index';
import { sanitizeText } from '../../src/lib/format';
import {
  attachViewer,
  createSimpleRateLimiter,
  requireAuth,
  securityHeaders,
  timingHeader,
  type AuthenticatedRequest,
} from './middleware';
import {
  buildCreatorInsights,
  createInitialServerStore,
  createServerPost,
  createUserFromSignUp,
  hydratePostForViewer,
  recordAudit,
  serverCanViewPost,
  type ServerStore,
} from './store';

export function createApp(customStore?: ServerStore) {
  const store = customStore ?? createInitialServerStore();
  const app = express();

  app.use(securityHeaders);
  app.use(timingHeader);
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(createSimpleRateLimiter(500, 60_000));
  app.use(attachViewer(store));

  app.get('/api/v1/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'project-x-api',
      storageMode: 'in-memory-dev',
      phase6MonetizationLocked: true,
      timestamp: new Date().toISOString(),
    });
  });

  // 1. IDENTITY & ONBOARDING
  app.post('/api/v1/auth/sign-in', (req, res) => {
    const parsed = SignInSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: parsed.error.issues[0]?.message ?? 'Invalid credentials' });
      return;
    }
    const idLower = parsed.data.identifier.trim().toLowerCase();
    const user =
      store.users.find((u) => u.username.toLowerCase() === idLower) ?? store.users[0]!;
    const token = `mock_session_${user.id.replace('usr_', '')}`;
    store.tokens[token] = user.id;
    recordAudit(store, user.id, 'auth.signin');
    res.json({ token, user });
  });

  app.post('/api/v1/auth/sign-up', (req, res) => {
    const parsed = SignUpSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: parsed.error.issues[0]?.message ?? 'Invalid sign-up input' });
      return;
    }
    try {
      const result = createUserFromSignUp(store, parsed.data.dateOfBirth);
      res.status(201).json(result);
    } catch (err) {
      res.status(403).json({ message: err instanceof Error ? err.message : 'Age verification failed' });
    }
  });

  app.get('/api/v1/auth/me', (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId;
    if (!viewerId) {
      res.json(null);
      return;
    }
    const user = store.users.find((u) => u.id === viewerId) ?? null;
    res.json(user);
  });

  app.post('/api/v1/profiles/me/onboarding', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const parsed = OnboardingProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: parsed.error.issues[0]?.message ?? 'Invalid profile data' });
      return;
    }
    const taken = store.users.some(
      (u) => u.id !== viewerId && u.username.toLowerCase() === parsed.data.username.toLowerCase(),
    );
    if (taken) {
      res.status(409).json({ message: 'That username is already taken.' });
      return;
    }
    const idx = store.users.findIndex((u) => u.id === viewerId);
    if (idx === -1) {
      res.status(404).json({ message: 'User not found' });
      return;
    }
    const updated = {
      ...store.users[idx]!,
      username: parsed.data.username,
      displayName: sanitizeText(parsed.data.displayName),
      bio: sanitizeText(parsed.data.bio ?? ''),
      city: sanitizeText(parsed.data.city ?? ''),
      privacy: parsed.data.privacy,
      interests: parsed.data.interests,
      onboardingCompleted: true,
    };
    store.users[idx] = updated;
    res.json(updated);
  });

  // 2. PROFILES
  app.get('/api/v1/profiles/:username', (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId;
    const targetUsername = req.params.username.toLowerCase();
    const profile = store.users.find((u) => u.username.toLowerCase() === targetUsername);
    if (!profile) {
      res.status(404).json({ message: 'Profile not found' });
      return;
    }

    const following = viewerId ? store.followingByUser[viewerId] ?? [] : [];
    const viewerBlocks = viewerId ? store.blockedByUser[viewerId] ?? [] : [];
    const viewerMutes = viewerId ? store.mutedByUser[viewerId] ?? [] : [];
    const pendingToTarget = viewerId
      ? (store.followRequestsToUser[profile.id] ?? []).includes(viewerId)
      : false;
    const targetFollowsViewer = viewerId
      ? (store.followingByUser[profile.id] ?? []).includes(viewerId)
      : false;

    const posts = store.posts
      .filter((p) => p.author.id === profile.id && serverCanViewPost(store, viewerId, p))
      .map((p) => hydratePostForViewer(store, viewerId, p))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const isOwner = viewerId === profile.id;
    const savedPosts = isOwner
      ? store.posts
          .filter((p) => store.savesByUser[viewerId!]?.has(p.id) && serverCanViewPost(store, viewerId, p))
          .map((p) => hydratePostForViewer(store, viewerId, p))
      : [];

    res.json({
      profile,
      relationship: {
        isFollowing: following.includes(profile.id),
        hasPendingFollowRequest: pendingToTarget,
        isFollowedBy: targetFollowsViewer,
        isBlocked: viewerBlocks.includes(profile.id),
        isMuted: viewerMutes.includes(profile.id),
      },
      posts,
      savedPosts,
    });
  });

  app.patch('/api/v1/profiles/me', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const idx = store.users.findIndex((u) => u.id === viewerId);
    if (idx === -1) {
      res.status(404).json({ message: 'Account not found' });
      return;
    }
    const patch = req.body as Partial<{
      displayName: string;
      bio: string;
      city: string;
      privacy: 'public' | 'private';
      interests: z.infer<typeof InterestCategorySchema>[];
    }>;
    const prev = store.users[idx]!;
    const next = {
      ...prev,
      displayName: patch.displayName !== undefined ? sanitizeText(patch.displayName) : prev.displayName,
      bio: patch.bio !== undefined ? sanitizeText(patch.bio) : prev.bio,
      city: patch.city !== undefined ? sanitizeText(patch.city) : prev.city,
      privacy: patch.privacy ?? prev.privacy,
      interests: patch.interests ?? prev.interests,
    };
    store.users[idx] = next;
    store.posts = store.posts.map((p) =>
      p.author.id === viewerId
        ? { ...p, author: { ...p.author, displayName: next.displayName, privacy: next.privacy, city: next.city } }
        : p,
    );
    res.json(next);
  });

  // 3. FEEDS (Keyset/Cursor pagination + can_view filtering first)
  app.get('/api/v1/feed', (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId;
    const mode = req.query.mode === 'following' ? 'following' : 'for-you';
    const limit = Math.min(25, Math.max(1, Number(req.query.limit) || 4));
    const offset = Number.parseInt(String(req.query.cursor ?? '0'), 10) || 0;

    const following = viewerId ? store.followingByUser[viewerId] ?? [] : [];
    const muted = viewerId ? store.mutedByUser[viewerId] ?? [] : [];

    let visible = store.posts
      .filter(
        (p) =>
          serverCanViewPost(store, viewerId, p) &&
          !(viewerId && store.hiddenByUser[viewerId]?.has(p.id)) &&
          !muted.includes(p.author.id),
      )
      .map((p) => hydratePostForViewer(store, viewerId, p));

    if (mode === 'following') {
      visible = visible
        .filter((p) => p.author.id === viewerId || following.includes(p.author.id))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } else {
      const viewer = viewerId ? store.users.find((u) => u.id === viewerId) : null;
      const interests = viewer?.interests ?? [];
      visible = [...visible].sort((a, b) => {
        const score = (post: PostItem) => {
          const ageHours = Math.max(1, (Date.now() - new Date(post.createdAt).getTime()) / 3600000);
          return 100 / ageHours + (following.includes(post.author.id) ? 35 : 0) + (interests.includes(post.category) ? 25 : 0);
        };
        return score(b) - score(a);
      });
    }

    const items = visible.slice(offset, offset + limit);
    const nextOffset = offset + items.length;
    const hasMore = nextOffset < visible.length;

    res.json({
      items,
      nextCursor: hasMore ? String(nextOffset) : null,
      hasMore,
      serverTimestamp: new Date().toISOString(),
    });
  });

  app.get('/api/v1/feed/motion', (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId;
    const muted = viewerId ? store.mutedByUser[viewerId] ?? [] : [];
    const items = store.posts
      .filter(
        (p) =>
          p.kind === 'motion' &&
          serverCanViewPost(store, viewerId, p) &&
          !(viewerId && store.hiddenByUser[viewerId]?.has(p.id)) &&
          !muted.includes(p.author.id),
      )
      .map((p) => hydratePostForViewer(store, viewerId, p));
    res.json(items);
  });

  // 4. EXPLORE & SEARCH
  app.get('/api/v1/explore/search', (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId;
    const q = String(req.query.q ?? '').trim().toLowerCase();
    const category = String(req.query.category ?? 'all');
    const filter = String(req.query.filter ?? 'all');
    const viewerBlocks = viewerId ? store.blockedByUser[viewerId] ?? [] : [];

    const visiblePosts = store.posts
      .filter(
        (p) =>
          serverCanViewPost(store, viewerId, p) &&
          !(viewerId && store.hiddenByUser[viewerId]?.has(p.id)),
      )
      .map((p) => hydratePostForViewer(store, viewerId, p));

    const posts = visiblePosts.filter((p) => {
      if (category !== 'all' && p.category !== category) return false;
      if (filter === 'motion' && p.kind !== 'motion') return false;
      if (filter === 'creators') return false;
      if (!q) return true;
      return (
        p.caption.toLowerCase().includes(q) ||
        p.author.displayName.toLowerCase().includes(q) ||
        p.author.username.toLowerCase().includes(q) ||
        (p.locationLabel?.toLowerCase().includes(q) ?? false) ||
        p.hashtags.some((h) => h.toLowerCase().includes(q))
      );
    });

    const creators = store.users.filter((u) => {
      if (viewerBlocks.includes(u.id)) return false;
      if (filter === 'posts' || filter === 'motion') return false;
      if (!q) return true;
      return (
        u.username.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        (u.city?.toLowerCase().includes(q) ?? false) ||
        u.bio.toLowerCase().includes(q)
      );
    });

    const tagSet = new Set<string>();
    for (const p of visiblePosts) {
      for (const h of p.hashtags) {
        if (!q || h.toLowerCase().includes(q)) tagSet.add(h);
      }
    }

    res.json({ posts, creators, hashtags: Array.from(tagSet).slice(0, 12) });
  });

  // 5. INTERACTIONS & CONTENT CREATION
  app.post('/api/v1/posts/:postId/like', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const post = store.posts.find((p) => p.id === req.params.postId);
    if (!post || !serverCanViewPost(store, viewerId, post)) {
      res.status(404).json({ message: 'Post not found' });
      return;
    }
    const likes = store.likesByPost[post.id] ?? new Set<string>();
    if (likes.has(viewerId)) {
      likes.delete(viewerId);
      post.counters.likes = Math.max(0, post.counters.likes - 1);
    } else {
      likes.add(viewerId);
      post.counters.likes += 1;
    }
    store.likesByPost[post.id] = likes;
    res.json(hydratePostForViewer(store, viewerId, post));
  });

  app.post('/api/v1/posts/:postId/save', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const post = store.posts.find((p) => p.id === req.params.postId);
    if (!post || !serverCanViewPost(store, viewerId, post)) {
      res.status(404).json({ message: 'Post not found' });
      return;
    }
    const saves = store.savesByUser[viewerId] ?? new Set<string>();
    if (saves.has(post.id)) {
      saves.delete(post.id);
      post.counters.saves = Math.max(0, post.counters.saves - 1);
    } else {
      saves.add(post.id);
      post.counters.saves += 1;
    }
    store.savesByUser[viewerId] = saves;
    res.json(hydratePostForViewer(store, viewerId, post));
  });

  app.post('/api/v1/posts/:postId/share', (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId;
    const post = store.posts.find((p) => p.id === req.params.postId);
    if (!post || !serverCanViewPost(store, viewerId, post)) {
      res.status(404).json({ message: 'Post not found' });
      return;
    }
    post.counters.shares += 1;
    res.json(hydratePostForViewer(store, viewerId, post));
  });

  app.post('/api/v1/posts/:postId/hide', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const set = store.hiddenByUser[viewerId] ?? new Set<string>();
    set.add(String(req.params.postId));
    store.hiddenByUser[viewerId] = set;
    res.status(204).end();
  });

  app.get('/api/v1/posts/:postId/comments', (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId;
    const postId = String(req.params.postId);
    const post = store.posts.find((p) => p.id === postId);
    if (!post || !serverCanViewPost(store, viewerId, post)) {
      res.status(404).json({ message: 'Post not found' });
      return;
    }
    res.json(store.comments[postId] ?? []);
  });

  app.post('/api/v1/posts/:postId/comments', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const postId = String(req.params.postId);
    const post = store.posts.find((p) => p.id === postId);
    const author = store.users.find((u) => u.id === viewerId);
    if (!post || !author || !serverCanViewPost(store, viewerId, post)) {
      res.status(404).json({ message: 'Post not found' });
      return;
    }
    const clean = sanitizeText(String(req.body?.body ?? ''));
    if (!clean) {
      res.status(400).json({ message: 'Comment body required' });
      return;
    }
    const comment = {
      id: `cmt_${Date.now()}`,
      postId: post.id,
      author: {
        id: author.id,
        username: author.username,
        displayName: author.displayName,
        avatarUrl: author.avatarUrl,
      },
      body: clean,
      createdAt: new Date().toISOString(),
    };
    store.comments[post.id] = [...(store.comments[post.id] ?? []), comment];
    post.counters.comments += 1;
    res.status(201).json(comment);
  });

  app.post('/api/v1/media/signed-upload', requireAuth, (req, res) => {
    const filename = String(req.body?.filename ?? 'upload.jpg');
    const sizeBytes = Number(req.body?.sizeBytes ?? 1_000_000);
    res.json({
      uploadId: `upl_${Date.now()}`,
      signedUrl: `https://r2-signed.projectx.local/uploads/${encodeURIComponent(filename)}`,
      storageKey: `media/raw/${Date.now()}_${filename}`,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      maxBytes: Math.max(sizeBytes, 80 * 1024 * 1024),
      chunkSizeBytes: 512 * 1024,
    });
  });

  app.post('/api/v1/posts', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const author = store.users.find((u) => u.id === viewerId);
    if (!author) {
      res.status(404).json({ message: 'Account not found' });
      return;
    }
    const schema = z.object({
      kind: z.enum(['photo', 'motion']),
      caption: z.string().min(1).max(1200),
      locationLabel: z.string().max(80).optional(),
      category: InterestCategorySchema,
      visibility: z.enum(['public', 'followers', 'private']),
      altText: z.string().max(300).default(''),
      previewUrl: z.string().min(1),
      aspectRatio: z.number().positive(),
      durationSec: z.number().positive().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: parsed.error.issues[0]?.message ?? 'Invalid post payload' });
      return;
    }
    const post = createServerPost(store, author, parsed.data);
    res.status(201).json(hydratePostForViewer(store, viewerId, post));
  });

  // 6. SOCIAL GRAPH
  app.post('/api/v1/graph/follow/:targetId', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const targetId = String(req.params.targetId);
    const target = store.users.find((u) => u.id === targetId);
    if (!target) {
      res.status(404).json({ message: 'Target user not found' });
      return;
    }
    const following = new Set(store.followingByUser[viewerId] ?? []);
    const pending = new Set(store.followRequestsToUser[target.id] ?? []);

    if (following.has(target.id)) {
      following.delete(target.id);
      target.followersCount = Math.max(0, target.followersCount - 1);
      const viewer = store.users.find((u) => u.id === viewerId);
      if (viewer) viewer.followingCount = Math.max(0, viewer.followingCount - 1);
    } else if (pending.has(viewerId)) {
      pending.delete(viewerId);
    } else if (target.privacy === 'private') {
      pending.add(viewerId);
    } else {
      following.add(target.id);
      target.followersCount += 1;
      const viewer = store.users.find((u) => u.id === viewerId);
      if (viewer) viewer.followingCount += 1;
    }
    store.followingByUser[viewerId] = Array.from(following);
    store.followRequestsToUser[target.id] = Array.from(pending);

    res.json({
      isFollowing: following.has(target.id),
      hasPendingFollowRequest: pending.has(viewerId),
      isFollowedBy: (store.followingByUser[target.id] ?? []).includes(viewerId),
      isBlocked: (store.blockedByUser[viewerId] ?? []).includes(target.id),
      isMuted: (store.mutedByUser[viewerId] ?? []).includes(target.id),
    });
  });

  app.post('/api/v1/graph/block/:targetId', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const targetId = String(req.params.targetId);
    const blocked = new Set(store.blockedByUser[viewerId] ?? []);
    const willBlock = !blocked.has(targetId);
    if (willBlock) {
      blocked.add(targetId);
      store.followingByUser[viewerId] = (store.followingByUser[viewerId] ?? []).filter((id) => id !== targetId);
      store.followingByUser[targetId] = (store.followingByUser[targetId] ?? []).filter((id) => id !== viewerId);
    } else {
      blocked.delete(targetId);
    }
    store.blockedByUser[viewerId] = Array.from(blocked);
    recordAudit(store, viewerId, `graph.block:${targetId}:${willBlock}`);
    res.json(willBlock);
  });

  app.post('/api/v1/graph/mute/:targetId', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const targetId = String(req.params.targetId);
    const muted = new Set(store.mutedByUser[viewerId] ?? []);
    const willMute = !muted.has(targetId);
    if (willMute) muted.add(targetId);
    else muted.delete(targetId);
    store.mutedByUser[viewerId] = Array.from(muted);
    res.json(willMute);
  });

  app.get('/api/v1/graph/safety-lists', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const blockedIds = store.blockedByUser[viewerId] ?? [];
    const mutedIds = store.mutedByUser[viewerId] ?? [];
    res.json({
      blocked: store.users.filter((u) => blockedIds.includes(u.id)),
      muted: store.users.filter((u) => mutedIds.includes(u.id)),
    });
  });

  app.post('/api/v1/graph/follow-requests/:actorId/:decision', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const { actorId, decision } = req.params;
    store.followRequestsToUser[viewerId] = (store.followRequestsToUser[viewerId] ?? []).filter(
      (id) => id !== actorId,
    );
    if (decision === 'accept') {
      const actorFollowing = new Set(store.followingByUser[actorId!] ?? []);
      if (!actorFollowing.has(viewerId)) {
        actorFollowing.add(viewerId);
        store.followingByUser[actorId!] = Array.from(actorFollowing);
        const viewer = store.users.find((u) => u.id === viewerId);
        const actor = store.users.find((u) => u.id === actorId);
        if (viewer) viewer.followersCount += 1;
        if (actor) actor.followingCount += 1;
      }
    }
    store.notifications = store.notifications.map((n) =>
      n.actor?.id === actorId && n.type === 'follow_request'
        ? {
            ...n,
            type: decision === 'accept' ? 'new_follower' : 'safety_update',
            summary: decision === 'accept' ? 'Follow request accepted' : 'Follow request declined',
            read: true,
            actionableFollowRequestId: null,
          }
        : n,
    );
    res.json(store.notifications);
  });

  // 7. NOTIFICATIONS, SAFETY, RECOMMENDATIONS, COMPLIANCE & ANALYTICS
  app.get('/api/v1/notifications', requireAuth, (_req, res) => {
    res.json(store.notifications);
  });

  app.post('/api/v1/notifications/read-all', requireAuth, (_req, res) => {
    store.notifications = store.notifications.map((n) => ({ ...n, read: true }));
    res.json(store.notifications);
  });

  app.post('/api/v1/safety/reports', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const schema = z.object({
      targetType: z.enum(['post', 'account']),
      targetId: z.string().min(1),
      reason: ReportReasonSchema,
      details: z.string().max(600).default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: 'Invalid report payload' });
      return;
    }
    store.reports.push({
      id: `rep_${Date.now()}`,
      reporterId: viewerId,
      targetType: parsed.data.targetType,
      targetId: parsed.data.targetId,
      reason: parsed.data.reason,
      details: sanitizeText(parsed.data.details),
      createdAt: new Date().toISOString(),
    });
    recordAudit(store, viewerId, `safety.report:${parsed.data.targetId}`);
    res.status(201).json({ ok: true });
  });

  app.get('/api/v1/safety/appeals', requireAuth, (_req, res) => {
    res.json(store.appeals);
  });

  app.post('/api/v1/safety/appeals', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const appeal = {
      id: `apl_${Date.now()}`,
      targetType: (req.body?.targetType === 'account' ? 'account' : 'post') as 'post' | 'account',
      targetId: String(req.body?.targetId ?? ''),
      status: 'submitted' as const,
      reason: sanitizeText(String(req.body?.reason ?? '')),
      createdAt: new Date().toISOString(),
    };
    store.appeals.unshift(appeal);
    recordAudit(store, viewerId, `safety.appeal:${appeal.targetId}`);
    res.status(201).json(appeal);
  });

  app.post('/api/v1/recommendations/reset', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const ts = new Date().toISOString();
    recordAudit(store, viewerId, 'recommendations.reset');
    res.json(ts);
  });

  app.post('/api/v1/compliance/export', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const user = store.users.find((u) => u.id === viewerId) ?? null;
    const posts = store.posts.filter((p) => p.author.id === viewerId);
    recordAudit(store, viewerId, 'compliance.data_export');
    res.json(
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          compliance: 'DPDP Act Personal Data Export',
          user,
          posts,
          followingIds: store.followingByUser[viewerId] ?? [],
          blockedIds: store.blockedByUser[viewerId] ?? [],
          mutedIds: store.mutedByUser[viewerId] ?? [],
        },
        null,
        2,
      ),
    );
  });

  app.delete('/api/v1/compliance/account', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    store.users = store.users.filter((u) => u.id !== viewerId);
    store.posts = store.posts.filter((p) => p.author.id !== viewerId);
    delete store.followingByUser[viewerId];
    delete store.blockedByUser[viewerId];
    delete store.mutedByUser[viewerId];
    recordAudit(store, viewerId, 'compliance.account_deleted');
    res.status(204).end();
  });

  app.get('/api/v1/analytics/creator-insights', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    res.json(buildCreatorInsights(store, viewerId));
  });

  // Phase 6 creator-ledger explicitly locked until legal, tax, fraud & provider approvals
  app.use('/api/v1/creator-ledger', (_req, res) => {
    res.status(403).json({
      code: 'PHASE_6_LOCKED',
      message: 'Creator monetization and payouts are locked pending Phase 6 legal, tax, and provider approvals.',
    });
  });

  return app;
}
