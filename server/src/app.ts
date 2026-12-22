import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { z } from 'zod';
import {
  CoverCropSchema,
  InterestCategorySchema,
  MuteScopeSchema,
  OnboardingProfileSchema,
  PlaybackSpeedSchema,
  PostVisibilitySchema,
  RecommendationFeedbackReasonSchema,
  ReportReasonSchema,
  SignInSchema,
  SignUpSchema,
  StyliqPillarSchema,
  VideoQualitySchema,
  type InterestCategory,
  type PostItem,
} from '../../src/contracts/index';
import { sanitizeText } from '../../src/lib/format';
import {
  allowedCorsOrigins,
  hasCloudinaryCredentials,
  hasR2Credentials,
  serverEnv,
} from './config/env';
import { checkDbHealth } from './database/pool';
import { requireActiveAccount } from './policies/authorization';
import { saveDevStoreFile } from './repositories/storePersistence';
import { OPENAPI_SPEC } from './openapi';
import { hashPassword, issueAccessToken, revokeAccessToken, verifyPassword } from './services/auth';
import {
  createCloudinarySignedUpload,
  validateCloudinaryMediaInput,
} from './services/cloudinary';
import { createUploadSession, validateUploadMetadata } from './services/storage';
import {
  attachViewer,
  createSimpleRateLimiter,
  requestContext,
  requireAuth,
  requireRole,
  safeErrorHandler,
  securityHeaders,
  timingAndLog,
  type AuthenticatedRequest,
} from './middleware';
import {
  buildCreatorInsights,
  buildPostStudioInsights,
  createInitialServerStore,
  createServerPost,
  createUserFromSignUp,
  getOrCreatePostSettings,
  hydratePostForViewer,
  isPostArchived,
  recordAudit,
  serverCanViewPost,
  type ServerStore,
} from './store';

export interface CreateAppOptions {
  persistFilePath?: string;
}

export function createApp(customStore?: ServerStore, options: CreateAppOptions = {}) {
  const store = customStore ?? createInitialServerStore();
  const persist = () => {
    if (options.persistFilePath) {
      saveDevStoreFile(options.persistFilePath, store);
    }
  };
  const app = express();
  app.set('trust proxy', serverEnv.TRUST_PROXY);

  const authRateLimiter = createSimpleRateLimiter(30, 60_000, 'auth');
  const uploadRateLimiter = createSimpleRateLimiter(20, 60_000, 'upload');
  const reportRateLimiter = createSimpleRateLimiter(15, 60_000, 'report');
  const activeGuard = requireActiveAccount(store);

  app.use(requestContext);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(securityHeaders);
  app.use(timingAndLog);
  app.use(
    cors({
      origin(origin, callback) {
        // Strictly restrict CORS to approved origins in ALL environments
        if (!origin || allowedCorsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('CORS origin blocked by policy'));
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key', 'X-Request-Id'],
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(createSimpleRateLimiter(500, 60_000, 'general'));
  app.use(attachViewer(store));

  app.get('/', (_req, res) => {
    res.json({
      service: 'styliq-api',
      status: 'ok',
      phase6MonetizationLocked: true,
      endpoints: {
        health: '/api/v1/health',
        ready: '/api/v1/ready',
        docs: '/api/v1/docs',
      },
    });
  });

  app.get('/api/v1/docs', (_req, res) => {
    res.json(OPENAPI_SPEC);
  });

  app.get('/api/v1/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'styliq-api',
      phase6MonetizationLocked: true,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/v1/ready', async (_req, res) => {
    const db = await checkDbHealth();
    const videoProvider = hasR2Credentials
      ? 'r2'
      : serverEnv.STORAGE_MODE === 'cloudinary' && hasCloudinaryCredentials
        ? 'cloudinary'
        : 'local-dev';
    res.json({
      status: db.mode === 'postgres' && !db.connected ? 'degraded' : 'ready',
      database: db,
      storage: {
        mode:
          serverEnv.STORAGE_MODE === 'cloudinary' && hasCloudinaryCredentials
            ? 'cloudinary'
            : hasR2Credentials
              ? 'r2'
              : 'local-dev',
        photos: {
          provider: hasCloudinaryCredentials ? 'cloudinary' : 'local-dev',
          configured: hasCloudinaryCredentials,
        },
        videos: {
          provider: videoProvider,
          configured: videoProvider !== 'local-dev',
        },
      },
      phase6MonetizationLocked: true,
      timestamp: new Date().toISOString(),
    });
  });

  // 1. IDENTITY & ONBOARDING
  app.post('/api/v1/auth/sign-in', authRateLimiter, async (req, res) => {
    const parsed = SignInSchema.strict().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: parsed.error.issues[0]?.message ?? 'Invalid credentials' });
      return;
    }
    const idLower = parsed.data.identifier.trim().toLowerCase();
    const user = store.users.find((u) => u.username.toLowerCase() === idLower);
    if (!user) {
      res.status(401).json({ code: 'INVALID_CREDENTIALS', message: 'Invalid username or password.' });
      return;
    }
    const hash = store.passwordHashes[user.id];
    if (!hash || !(await verifyPassword(parsed.data.password, hash))) {
      res.status(401).json({ code: 'INVALID_CREDENTIALS', message: 'Invalid username or password.' });
      return;
    }
    const accountStatus = store.accountStatusByUser[user.id] ?? 'active';
    if (accountStatus !== 'active') {
      res.status(403).json({
        code: 'ACCOUNT_RESTRICTED',
        message: 'Your account is currently restricted and cannot sign in.',
      });
      return;
    }
    const role = store.rolesByUser[user.id] ?? 'user';
    const token = issueAccessToken(user.id, role);
    recordAudit(store, user.id, 'auth.signin');
    res.json({ token, user });
  });

  app.post('/api/v1/auth/sign-up', authRateLimiter, async (req, res) => {
    const parsed = SignUpSchema.strict().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: parsed.error.issues[0]?.message ?? 'Invalid sign-up input' });
      return;
    }
    try {
      const result = createUserFromSignUp(store, parsed.data.dateOfBirth);
      store.passwordHashes[result.user.id] = await hashPassword(parsed.data.password);
      store.rolesByUser[result.user.id] = 'user';
      const token = issueAccessToken(result.user.id, 'user');
      res.status(201).json({ token, user: result.user });
    } catch (err) {
      res.status(403).json({ message: err instanceof Error ? err.message : 'Age verification failed' });
    }
  });

  app.post('/api/v1/auth/logout', requireAuth, (req, res) => {
    const authHeader = req.header('authorization');
    if (authHeader?.startsWith('Bearer ')) {
      revokeAccessToken(authHeader.slice('Bearer '.length).trim());
    }
    recordAudit(store, (req as AuthenticatedRequest).viewerId, 'auth.logout');
    res.status(204).end();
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

  app.post('/api/v1/profiles/me/onboarding', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const parsed = OnboardingProfileSchema.strict().safeParse(req.body);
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
    persist();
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
      .filter(
        (p) =>
          p.author.id === profile.id &&
          !isPostArchived(store, p.id) &&
          serverCanViewPost(store, viewerId, p),
      )
      .map((p) => hydratePostForViewer(store, viewerId, p))
      .sort((a, b) => {
        const pinA = a.settingsSummary?.pinPosition ?? 999;
        const pinB = b.settingsSummary?.pinPosition ?? 999;
        if (pinA !== pinB) return pinA - pinB;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });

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

  app.patch('/api/v1/profiles/me', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const idx = store.users.findIndex((u) => u.id === viewerId);
    if (idx === -1) {
      res.status(404).json({ message: 'Account not found' });
      return;
    }
    // SEC-007: .strict() rejects mass-assignment of role, accountStatus, ageVerificationStatus, counters
    const patchSchema = z
      .object({
        displayName: z.string().min(1).max(50).optional(),
        bio: z.string().max(220).optional(),
        city: z.string().max(60).optional(),
        privacy: z.enum(['public', 'private']).optional(),
        interests: z.array(InterestCategorySchema).max(8).optional(),
      })
      .strict();
    const parsed = patchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: parsed.error.issues[0]?.message ?? 'Invalid profile update' });
      return;
    }
    const patch = parsed.data;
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
    persist();
    res.json(next);
  });

  // 3. FEEDS (Keyset/Cursor pagination + can_view filtering first)
  app.get('/api/v1/feed', (req, res) => {
    const querySchema = z.object({
      mode: z.enum(['for-you', 'following']).optional().default('for-you'),
      limit: z.coerce.number().int().min(1).max(25).optional().default(4),
      cursor: z.string().regex(/^\d+$/).optional(),
    });
    const parsedQuery = querySchema.safeParse(req.query);
    if (!parsedQuery.success) {
      res.status(400).json({
        code: 'INVALID_QUERY',
        message: 'Invalid feed pagination parameters.',
      });
      return;
    }
    const viewerId = (req as AuthenticatedRequest).viewerId;
    const mode = parsedQuery.data.mode;
    const limit = parsedQuery.data.limit;
    const offset = parsedQuery.data.cursor ? Number.parseInt(parsedQuery.data.cursor, 10) : 0;

    const following = viewerId ? store.followingByUser[viewerId] ?? [] : [];
    const muted = viewerId ? store.mutedByUser[viewerId] ?? [] : [];
    const muteScopes = viewerId ? store.muteScopeByUser[viewerId] ?? {} : {};
    const recPrefs = viewerId ? store.recPreferencesByUser[viewerId] : undefined;
    const avoidedTopics = new Set(recPrefs?.avoidedTopics ?? []);
    const interestedTopics = new Set(recPrefs?.interestedTopics ?? []);
    const userFeedback = viewerId
      ? store.recFeedback.filter((f) => f.userId === viewerId)
      : [];
    const notInterestedPostIds = new Set(
      userFeedback.filter((f) => f.type === 'not_interested' || f.type === 'hide').map((f) => f.postId),
    );
    const penalizedCategories = new Set<string>();
    const penalizedAuthors = new Set<string>();
    const boostedCategories = new Set<string>();
    for (const fb of userFeedback) {
      const target = store.posts.find((p) => p.id === fb.postId);
      if (!target) continue;
      if (fb.type === 'not_interested') {
        if (fb.reason === 'creator_not_interested') {
          penalizedAuthors.add(target.author.id);
        } else {
          penalizedCategories.add(target.category);
        }
      } else if (fb.type === 'more_like_this') {
        boostedCategories.add(target.category);
      }
    }

    let visible = store.posts
      .filter((p) => {
        if (isPostArchived(store, p.id)) return false;
        if (!serverCanViewPost(store, viewerId, p)) return false;
        if (viewerId && store.hiddenByUser[viewerId]?.has(p.id)) return false;
        if (notInterestedPostIds.has(p.id)) return false;
        if (muted.includes(p.author.id)) {
          const scope = muteScopes[p.author.id] ?? 'all';
          if (scope === 'all' || (scope === 'motion' && p.kind === 'motion') || (scope === 'posts' && p.kind !== 'motion')) {
            return false;
          }
        }
        return true;
      })
      .map((p) => hydratePostForViewer(store, viewerId, p));

    if (mode === 'following') {
      visible = visible
        .filter((p) => p.author.id === viewerId || following.includes(p.author.id))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } else {
      const viewer = viewerId ? store.users.find((u) => u.id === viewerId) : null;
      const allowSignals = recPrefs?.allowInterestSignals ?? true;
      const interests = allowSignals ? viewer?.interests ?? [] : [];
      visible = [...visible].sort((a, b) => {
        const score = (post: PostItem) => {
          const ageHours = Math.max(1, (Date.now() - new Date(post.createdAt).getTime()) / 3600000);
          let val = 100 / ageHours;
          if (following.includes(post.author.id)) val += 35;
          if (interests.includes(post.category)) val += 25;
          if (interestedTopics.has(post.category) || boostedCategories.has(post.category)) val += 30;
          if (avoidedTopics.has(post.category) || penalizedCategories.has(post.category)) val -= 60;
          if (penalizedAuthors.has(post.author.id)) val -= 80;
          return val;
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
    const muteScopes = viewerId ? store.muteScopeByUser[viewerId] ?? {} : {};
    const items = store.posts
      .filter((p) => {
        if (p.kind !== 'motion') return false;
        if (isPostArchived(store, p.id)) return false;
        if (!serverCanViewPost(store, viewerId, p)) return false;
        if (viewerId && store.hiddenByUser[viewerId]?.has(p.id)) return false;
        if (muted.includes(p.author.id)) {
          const scope = muteScopes[p.author.id] ?? 'all';
          if (scope === 'all' || scope === 'motion') return false;
        }
        return true;
      })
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
          !isPostArchived(store, p.id) &&
          !store.postSettingsById[p.id]?.hideFromDiscovery &&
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
  // Explicit Idempotent Engagement Routes (PUT = add, DELETE = remove)
  app.put('/api/v1/posts/:postId/like', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const post = store.posts.find((p) => p.id === req.params.postId);
    if (!post || !serverCanViewPost(store, viewerId, post)) {
      res.status(404).json({ message: 'Post not found' });
      return;
    }
    const likes = store.likesByPost[post.id] ?? new Set<string>();
    if (!likes.has(viewerId)) {
      likes.add(viewerId);
      post.counters.likes += 1;
      store.likesByPost[post.id] = likes;
      persist();
    }
    res.json(hydratePostForViewer(store, viewerId, post));
  });

  app.delete('/api/v1/posts/:postId/like', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const post = store.posts.find((p) => p.id === req.params.postId);
    if (!post || !serverCanViewPost(store, viewerId, post)) {
      res.status(404).json({ message: 'Post not found' });
      return;
    }
    const likes = store.likesByPost[post.id] ?? new Set<string>();
    if (likes.delete(viewerId)) {
      post.counters.likes = Math.max(0, post.counters.likes - 1);
      persist();
    }
    res.json(hydratePostForViewer(store, viewerId, post));
  });

  app.put('/api/v1/posts/:postId/save', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const post = store.posts.find((p) => p.id === req.params.postId);
    if (!post || !serverCanViewPost(store, viewerId, post)) {
      res.status(404).json({ message: 'Post not found' });
      return;
    }
    const saves = store.savesByUser[viewerId] ?? new Set<string>();
    if (!saves.has(post.id)) {
      saves.add(post.id);
      post.counters.saves += 1;
      store.savesByUser[viewerId] = saves;
      persist();
    }
    res.json(hydratePostForViewer(store, viewerId, post));
  });

  app.delete('/api/v1/posts/:postId/save', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const post = store.posts.find((p) => p.id === req.params.postId);
    if (!post || !serverCanViewPost(store, viewerId, post)) {
      res.status(404).json({ message: 'Post not found' });
      return;
    }
    const saves = store.savesByUser[viewerId] ?? new Set<string>();
    if (saves.delete(post.id)) {
      post.counters.saves = Math.max(0, post.counters.saves - 1);
      persist();
    }
    res.json(hydratePostForViewer(store, viewerId, post));
  });

  app.post('/api/v1/posts/:postId/like', requireAuth, activeGuard, (req, res) => {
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
    persist();
    res.json(hydratePostForViewer(store, viewerId, post));
  });

  app.post('/api/v1/posts/:postId/save', requireAuth, activeGuard, (req, res) => {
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
    persist();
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

  app.post('/api/v1/posts/:postId/hide', requireAuth, activeGuard, (req, res) => {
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

  app.post('/api/v1/posts/:postId/comments', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const postId = String(req.params.postId);
    const post = store.posts.find((p) => p.id === postId);
    const author = store.users.find((u) => u.id === viewerId);
    if (!post || !author || !serverCanViewPost(store, viewerId, post)) {
      res.status(404).json({ message: 'Post not found' });
      return;
    }
    const postSettings = store.postSettingsById[post.id];
    if (postSettings && !postSettings.commentsEnabled) {
      res.status(403).json({
        code: 'COMMENTS_DISABLED',
        message: 'Comments are turned off for this post.',
      });
      return;
    }
    const commentSchema = z.object({ body: z.string().trim().min(1).max(500) }).strict();
    const parsed = commentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: parsed.error.issues[0]?.message ?? 'Comment body required' });
      return;
    }
    const clean = sanitizeText(parsed.data.body);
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
    persist();
    res.status(201).json(comment);
  });

  app.post('/api/v1/media/signed-upload', requireAuth, activeGuard, uploadRateLimiter, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const schema = z
      .object({
        filename: z.string().min(1).max(200),
        mimeType: z.string().optional(),
        sizeBytes: z.number().finite().positive(),
      })
      .strict();
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ code: 'INVALID_MEDIA', message: parsed.error.issues[0]?.message ?? 'Invalid upload payload' });
      return;
    }
    const mimeType =
      parsed.data.mimeType ??
      (parsed.data.filename.toLowerCase().endsWith('.mp4') ? 'video/mp4' : 'image/jpeg');
    const check = validateUploadMetadata(mimeType, parsed.data.sizeBytes);
    if (!check.ok) {
      res.status(400).json({ code: 'INVALID_MEDIA', message: check.message });
      return;
    }
    const session = createUploadSession({ ownerId: viewerId, mimeType, sizeBytes: parsed.data.sizeBytes });
    store.uploadSessions[session.uploadId] = {
      ownerId: viewerId,
      storageKey: session.storageKey,
      mimeType,
      sizeBytes: parsed.data.sizeBytes,
      status: 'pending',
      exifStripped: false,
      scanStatus: 'pending',
    };
    persist();
    res.json(session);
  });

  app.post('/api/v1/media/cloudinary-signature', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const schema = z
      .object({
        mimeType: z.string().min(1),
        sizeBytes: z.number().positive(),
        visibility: PostVisibilitySchema.default('public'),
      })
      .strict();
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: parsed.error.issues[0]?.message ?? 'Invalid photo payload' });
      return;
    }
    const check = validateCloudinaryMediaInput(parsed.data.mimeType, parsed.data.sizeBytes);
    if (!check.ok) {
      res.status(400).json({ code: 'INVALID_MEDIA', message: check.message });
      return;
    }
    const signed = createCloudinarySignedUpload({
      ownerId: viewerId,
      mimeType: parsed.data.mimeType,
      sizeBytes: parsed.data.sizeBytes,
      visibility: parsed.data.visibility,
    });
    if (!signed) {
      res.status(503).json({
        code: 'STORAGE_NOT_CONFIGURED',
        message: 'Cloudinary photo storage credentials are not configured on the server.',
      });
      return;
    }
    res.json(signed);
  });

  app.post('/api/v1/media/uploads/:id/complete', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const upload = store.uploadSessions[String(req.params.id)];
    if (!upload || upload.ownerId !== viewerId) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Upload session not found.' });
      return;
    }
    // Safe default: stays pending/processing until a verified worker strips EXIF and scans
    upload.status = 'processing';
    upload.exifStripped = false;
    upload.scanStatus = 'pending';
    recordAudit(store, viewerId, `media.upload_complete:${req.params.id}`);
    persist();
    res.json({
      uploadId: req.params.id,
      status: 'processing',
      exifStripped: false,
      scanStatus: 'pending',
    });
  });

  app.get('/api/v1/media/:id/status', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const upload = store.uploadSessions[String(req.params.id)];
    if (!upload || upload.ownerId !== viewerId) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Media asset not found.' });
      return;
    }
    res.json({ uploadId: req.params.id, status: upload.status });
  });

  app.delete('/api/v1/posts/:postId', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const post = store.posts.find((p) => p.id === req.params.postId);
    if (!post) {
      res.status(404).json({ message: 'Post not found' });
      return;
    }
    if (post.author.id !== viewerId) {
      res.status(403).json({ code: 'FORBIDDEN', message: 'You can only delete your own posts.' });
      return;
    }
    store.posts = store.posts.filter((p) => p.id !== post.id);
    delete store.postSettingsById[post.id];
    recordAudit(store, viewerId, `content.delete:${post.id}`);
    persist();
    res.status(204).end();
  });

  app.delete('/api/v1/comments/:commentId', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const commentId = String(req.params.commentId);
    for (const [postId, list] of Object.entries(store.comments)) {
      const target = list.find((c) => c.id === commentId);
      if (!target) continue;
      const post = store.posts.find((p) => p.id === postId);
      const isPostOwner = post?.author.id === viewerId;
      if (target.author.id !== viewerId && !isPostOwner) {
        res.status(403).json({ code: 'FORBIDDEN', message: 'You can only delete your own comments or comments on your posts.' });
        return;
      }
      store.comments[postId] = list.filter((c) => c.id !== commentId);
      if (post) post.counters.comments = Math.max(0, post.counters.comments - 1);
      persist();
      res.status(204).end();
      return;
    }
    res.status(404).json({ message: 'Comment not found' });
  });

  app.post('/api/v1/posts', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const author = store.users.find((u) => u.id === viewerId);
    if (!author) {
      res.status(404).json({ message: 'Account not found' });
      return;
    }
    const schema = z
      .object({
        kind: z.enum(['photo', 'motion', 'carousel']),
        caption: z.string().min(1).max(1200),
        locationLabel: z.string().max(80).optional(),
        category: InterestCategorySchema,
        pillar: StyliqPillarSchema.optional(),
        visibility: z.enum(['public', 'followers', 'private']),
        altText: z.string().max(300).default(''),
        previewUrl: z.string().min(1),
        aspectRatio: z.number().positive(),
        durationSec: z.number().positive().optional(),
        mediaItems: z
          .array(
            z
              .object({
                previewUrl: z.string().min(1),
                aspectRatio: z.number().positive(),
                altText: z.string().max(300).optional(),
                kind: z.enum(['image', 'video']).optional(),
                durationSec: z.number().positive().optional(),
              })
              .strict(),
          )
          .max(10)
          .optional(),
      })
      .strict();
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: parsed.error.issues[0]?.message ?? 'Invalid post payload' });
      return;
    }
    const post = createServerPost(store, author, parsed.data);
    persist();
    res.status(201).json(hydratePostForViewer(store, viewerId, post));
  });

  app.get('/api/v1/posts/archived', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const archived = store.posts
      .filter((p) => p.author.id === viewerId && isPostArchived(store, p.id))
      .map((p) => hydratePostForViewer(store, viewerId, p))
      .sort((a, b) => {
        const tsA = new Date(a.settingsSummary?.archivedAt ?? a.createdAt).getTime();
        const tsB = new Date(b.settingsSummary?.archivedAt ?? b.createdAt).getTime();
        return tsB - tsA;
      });
    res.json(archived);
  });

  app.get('/api/v1/posts/:postId/settings', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const post = store.posts.find((p) => p.id === req.params.postId);
    if (!post) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Post not found.' });
      return;
    }
    if (post.author.id !== viewerId) {
      res.status(403).json({ code: 'FORBIDDEN', message: 'Only the post owner can view studio settings.' });
      return;
    }
    res.json(getOrCreatePostSettings(store, post));
  });

  app.patch('/api/v1/posts/:postId/settings', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const post = store.posts.find((p) => p.id === req.params.postId);
    if (!post) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Post not found.' });
      return;
    }
    if (post.author.id !== viewerId) {
      res.status(403).json({ code: 'FORBIDDEN', message: 'Only the post owner can update studio settings.' });
      return;
    }
    const schema = z
      .object({
        visibility: PostVisibilitySchema.optional(),
        commentsEnabled: z.boolean().optional(),
        showLikeCount: z.boolean().optional(),
        showShareCount: z.boolean().optional(),
        reuseEnabled: z.boolean().optional(),
        hideLocation: z.boolean().optional(),
        hideFromDiscovery: z.boolean().optional(),
      })
      .strict();
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: parsed.error.issues[0]?.message ?? 'Invalid settings update' });
      return;
    }
    const current = getOrCreatePostSettings(store, post);
    const author = store.users.find((u) => u.id === viewerId);
    // Private accounts must not expose a post publicly beyond account privacy
    if (parsed.data.visibility === 'public' && author?.privacy === 'private') {
      res.status(400).json({
        code: 'ACCOUNT_PRIVATE',
        message: 'Switch your account to Public before making an individual post public.',
      });
      return;
    }
    if (parsed.data.visibility) {
      post.visibility = parsed.data.visibility;
    }
    const next = {
      ...current,
      ...parsed.data,
      visibility: post.visibility,
      updatedAt: new Date().toISOString(),
    };
    store.postSettingsById[post.id] = next;
    recordAudit(store, viewerId, `content.settings_update:${post.id}`);
    persist();
    res.json(next);
  });

  app.post('/api/v1/posts/:postId/archive', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const post = store.posts.find((p) => p.id === req.params.postId);
    if (!post) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Post not found.' });
      return;
    }
    if (post.author.id !== viewerId) {
      res.status(403).json({ code: 'FORBIDDEN', message: 'Only the post owner can archive this post.' });
      return;
    }
    const current = getOrCreatePostSettings(store, post);
    const nowIso = new Date().toISOString();
    store.postSettingsById[post.id] = {
      ...current,
      archivedAt: nowIso,
      pinnedAt: null,
      pinPosition: null,
      updatedAt: nowIso,
    };
    recordAudit(store, viewerId, `content.archive:${post.id}`);
    persist();
    res.json(hydratePostForViewer(store, viewerId, post));
  });

  app.post('/api/v1/posts/:postId/restore', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const post = store.posts.find((p) => p.id === req.params.postId);
    if (!post) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Post not found.' });
      return;
    }
    if (post.author.id !== viewerId) {
      res.status(403).json({ code: 'FORBIDDEN', message: 'Only the post owner can restore this post.' });
      return;
    }
    const current = getOrCreatePostSettings(store, post);
    store.postSettingsById[post.id] = {
      ...current,
      archivedAt: null,
      updatedAt: new Date().toISOString(),
    };
    recordAudit(store, viewerId, `content.restore:${post.id}`);
    persist();
    res.json(hydratePostForViewer(store, viewerId, post));
  });

  app.put('/api/v1/posts/:postId/pin', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const post = store.posts.find((p) => p.id === req.params.postId);
    if (!post) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Post not found.' });
      return;
    }
    if (post.author.id !== viewerId) {
      res.status(403).json({ code: 'FORBIDDEN', message: 'Only the post owner can pin this post.' });
      return;
    }
    if (isPostArchived(store, post.id)) {
      res.status(400).json({ code: 'POST_ARCHIVED', message: 'Restore archived posts before pinning.' });
      return;
    }
    const current = getOrCreatePostSettings(store, post);
    if (!current.pinnedAt) {
      const pinnedOwned = store.posts.filter(
        (p) => p.author.id === viewerId && Boolean(store.postSettingsById[p.id]?.pinnedAt),
      );
      if (pinnedOwned.length >= 3) {
        res.status(400).json({
          code: 'PIN_LIMIT_REACHED',
          message: 'You can pin up to 3 posts on your profile.',
        });
        return;
      }
      const position = (pinnedOwned.length + 1) as 1 | 2 | 3;
      const nowIso = new Date().toISOString();
      store.postSettingsById[post.id] = {
        ...current,
        pinnedAt: nowIso,
        pinPosition: position,
        updatedAt: nowIso,
      };
      recordAudit(store, viewerId, `content.pin:${post.id}`);
      persist();
    }
    res.json(hydratePostForViewer(store, viewerId, post));
  });

  app.delete('/api/v1/posts/:postId/pin', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const post = store.posts.find((p) => p.id === req.params.postId);
    if (!post) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Post not found.' });
      return;
    }
    if (post.author.id !== viewerId) {
      res.status(403).json({ code: 'FORBIDDEN', message: 'Only the post owner can unpin this post.' });
      return;
    }
    const current = getOrCreatePostSettings(store, post);
    store.postSettingsById[post.id] = {
      ...current,
      pinnedAt: null,
      pinPosition: null,
      updatedAt: new Date().toISOString(),
    };
    recordAudit(store, viewerId, `content.unpin:${post.id}`);
    persist();
    res.json(hydratePostForViewer(store, viewerId, post));
  });

  app.patch('/api/v1/posts/:postId/cover', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const post = store.posts.find((p) => p.id === req.params.postId);
    if (!post) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Post not found.' });
      return;
    }
    if (post.author.id !== viewerId) {
      res.status(403).json({ code: 'FORBIDDEN', message: 'Only the post owner can adjust the cover.' });
      return;
    }
    const schema = z
      .object({
        coverMediaId: z.string().min(1).optional(),
        coverCrop: CoverCropSchema.optional(),
      })
      .strict();
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: parsed.error.issues[0]?.message ?? 'Invalid cover update' });
      return;
    }
    const current = getOrCreatePostSettings(store, post);
    store.postSettingsById[post.id] = {
      ...current,
      coverMediaId: parsed.data.coverMediaId ?? current.coverMediaId,
      coverCrop: parsed.data.coverCrop ?? current.coverCrop,
      updatedAt: new Date().toISOString(),
    };
    persist();
    res.json(store.postSettingsById[post.id]);
  });

  app.get('/api/v1/posts/:postId/insights', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const post = store.posts.find((p) => p.id === req.params.postId);
    if (!post) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Post not found.' });
      return;
    }
    if (post.author.id !== viewerId) {
      res.status(403).json({ code: 'FORBIDDEN', message: 'Only the post owner can view post insights.' });
      return;
    }
    res.json(buildPostStudioInsights(post));
  });

  app.patch('/api/v1/posts/:postId', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const post = store.posts.find((p) => p.id === req.params.postId);
    if (!post) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Post not found.' });
      return;
    }
    if (post.author.id !== viewerId) {
      res.status(403).json({ code: 'FORBIDDEN', message: 'You can only update your own posts.' });
      return;
    }
    const schema = z
      .object({
        caption: z.string().trim().min(1).max(1200).optional(),
        locationLabel: z.string().max(80).nullable().optional(),
        altText: z.string().max(300).optional(),
        pillar: StyliqPillarSchema.optional(),
        category: InterestCategorySchema.optional(),
        visibility: PostVisibilitySchema.optional(),
      })
      .strict();
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: parsed.error.issues[0]?.message ?? 'Invalid post update' });
      return;
    }
    if (parsed.data.caption !== undefined) {
      post.caption = sanitizeText(parsed.data.caption);
      post.hashtags = Array.from(
        new Set(
          (parsed.data.caption.match(/#[a-zA-Z0-9_]+/g) ?? []).map((h) => h.slice(1).toLowerCase()),
        ),
      );
    }
    if (parsed.data.locationLabel !== undefined) {
      post.locationLabel = parsed.data.locationLabel
        ? sanitizeText(parsed.data.locationLabel)
        : undefined;
    }
    if (parsed.data.altText !== undefined && post.media[0]) {
      post.media[0].altText = sanitizeText(parsed.data.altText);
    }
    if (parsed.data.pillar !== undefined) post.pillar = parsed.data.pillar;
    if (parsed.data.category !== undefined) post.category = parsed.data.category;
    if (parsed.data.visibility !== undefined) post.visibility = parsed.data.visibility;
    const settings = getOrCreatePostSettings(store, post);
    store.postSettingsById[post.id] = {
      ...settings,
      visibility: post.visibility,
      updatedAt: new Date().toISOString(),
    };
    recordAudit(store, viewerId, `content.update:${post.id}`);
    persist();
    res.json(hydratePostForViewer(store, viewerId, post));
  });

  // 6. SOCIAL GRAPH
  app.post('/api/v1/graph/follow/:targetId', requireAuth, activeGuard, (req, res) => {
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

  app.post('/api/v1/graph/block/:targetId', requireAuth, activeGuard, (req, res) => {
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

  app.post('/api/v1/graph/mute/:targetId', requireAuth, activeGuard, (req, res) => {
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

  app.post('/api/v1/graph/follow-requests/:actorId/:decision', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const { actorId, decision } = req.params;
    if (decision !== 'accept' && decision !== 'decline') {
      res.status(400).json({ code: 'INVALID_DECISION', message: 'Decision must be accept or decline.' });
      return;
    }
    const pendingList = store.followRequestsToUser[viewerId] ?? [];
    if (!pendingList.includes(String(actorId))) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'No pending follow request from this user.' });
      return;
    }
    store.followRequestsToUser[viewerId] = pendingList.filter((id) => id !== actorId);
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
      n.recipientId === viewerId && n.actor?.id === actorId && n.type === 'follow_request'
        ? {
            ...n,
            type: decision === 'accept' ? 'new_follower' : 'safety_update',
            summary: decision === 'accept' ? 'Follow request accepted' : 'Follow request declined',
            read: true,
            actionableFollowRequestId: null,
          }
        : n,
    );
    persist();
    res.json(store.notifications.filter((n) => n.recipientId === viewerId));
  });

  // 7. NOTIFICATIONS, SAFETY, RECOMMENDATIONS, COMPLIANCE & ANALYTICS
  app.get('/api/v1/notifications', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    res.json(store.notifications.filter((n) => n.recipientId === viewerId));
  });

  app.post('/api/v1/notifications/read-all', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    store.notifications = store.notifications.map((n) =>
      n.recipientId === viewerId ? { ...n, read: true } : n,
    );
    persist();
    res.json(store.notifications.filter((n) => n.recipientId === viewerId));
  });

  app.post('/api/v1/safety/reports', requireAuth, activeGuard, reportRateLimiter, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const schema = z
      .object({
        targetType: z.enum(['post', 'account']),
        targetId: z.string().min(1),
        reason: ReportReasonSchema,
        details: z.string().max(600).default(''),
      })
      .strict();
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
      status: 'submitted',
      createdAt: new Date().toISOString(),
    });
    recordAudit(store, viewerId, `safety.report:${parsed.data.targetId}`);
    persist();
    res.status(201).json({ ok: true });
  });

  app.post('/api/v1/reports', requireAuth, activeGuard, reportRateLimiter, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const schema = z
      .object({
        targetType: z.enum(['post', 'account']),
        targetId: z.string().min(1),
        reason: ReportReasonSchema,
        details: z.string().max(600).default(''),
      })
      .strict();
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: 'Invalid report payload' });
      return;
    }
    const report = {
      id: `rep_${Date.now()}`,
      reporterId: viewerId,
      targetType: parsed.data.targetType,
      targetId: parsed.data.targetId,
      reason: parsed.data.reason,
      details: sanitizeText(parsed.data.details),
      status: 'submitted' as const,
      createdAt: new Date().toISOString(),
    };
    store.reports.unshift(report);
    recordAudit(store, viewerId, `safety.report:${parsed.data.targetId}`);
    persist();
    res.status(201).json({
      id: report.id,
      targetType: report.targetType,
      targetId: report.targetId,
      reason: report.reason,
      status: report.status,
      createdAt: report.createdAt,
    });
  });

  app.get('/api/v1/me/reports', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const mine = store.reports
      .filter((r) => r.reporterId === viewerId)
      .map((r) => ({
        id: r.id,
        targetType: r.targetType,
        targetId: r.targetId,
        reason: r.reason,
        status: r.status,
        createdAt: r.createdAt,
      }));
    res.json(mine);
  });

  // Permission-verified Download & Remix authorization endpoints
  app.post('/api/v1/posts/:postId/download-authorization', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const post = store.posts.find((p) => p.id === req.params.postId);
    if (!post || !serverCanViewPost(store, viewerId, post)) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Post not found or unavailable.' });
      return;
    }
    if (post.visibility !== 'public' && post.author.id !== viewerId) {
      res.status(403).json({
        code: 'DOWNLOAD_RESTRICTED',
        message: 'Downloads are disabled for private or followers-only posts.',
      });
      return;
    }
    const media = post.media[0];
    if (!media) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Media not found.' });
      return;
    }
    res.json({
      authorized: true,
      mediaUrl: media.previewUrl,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
    });
  });

  app.post('/api/v1/posts/:postId/remix-authorization', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const post = store.posts.find((p) => p.id === req.params.postId);
    if (!post || !serverCanViewPost(store, viewerId, post)) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Post not found or unavailable.' });
      return;
    }
    const settings = store.postSettingsById[post.id];
    if (!settings?.reuseEnabled) {
      res.status(403).json({
        code: 'REMIX_DISABLED',
        message: 'The creator has disabled Motion reuse for this post.',
      });
      return;
    }
    res.json({
      authorized: true,
      postId: post.id,
      attributionUsername: post.author.username,
    });
  });

  // Scoped Mute & Idempotent Block routes
  app.put('/api/v1/users/:userId/mute', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const targetId = String(req.params.userId);
    const parsed = z.object({ scope: MuteScopeSchema.default('all') }).strict().safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ message: 'Invalid mute scope' });
      return;
    }
    const muted = new Set(store.mutedByUser[viewerId] ?? []);
    muted.add(targetId);
    store.mutedByUser[viewerId] = Array.from(muted);
    store.muteScopeByUser[viewerId] = {
      ...(store.muteScopeByUser[viewerId] ?? {}),
      [targetId]: parsed.data.scope,
    };
    persist();
    res.json({ muted: true, scope: parsed.data.scope });
  });

  app.delete('/api/v1/users/:userId/mute', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const targetId = String(req.params.userId);
    store.mutedByUser[viewerId] = (store.mutedByUser[viewerId] ?? []).filter((id) => id !== targetId);
    if (store.muteScopeByUser[viewerId]) {
      delete store.muteScopeByUser[viewerId]![targetId];
    }
    persist();
    res.json({ muted: false });
  });

  app.put('/api/v1/users/:userId/block', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const targetId = String(req.params.userId);
    const blocked = new Set(store.blockedByUser[viewerId] ?? []);
    blocked.add(targetId);
    store.blockedByUser[viewerId] = Array.from(blocked);
    store.followingByUser[viewerId] = (store.followingByUser[viewerId] ?? []).filter((id) => id !== targetId);
    store.followingByUser[targetId] = (store.followingByUser[targetId] ?? []).filter((id) => id !== viewerId);
    recordAudit(store, viewerId, `graph.block:${targetId}:true`);
    persist();
    res.json({ blocked: true });
  });

  app.delete('/api/v1/users/:userId/block', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const targetId = String(req.params.userId);
    store.blockedByUser[viewerId] = (store.blockedByUser[viewerId] ?? []).filter((id) => id !== targetId);
    recordAudit(store, viewerId, `graph.block:${targetId}:false`);
    persist();
    res.json({ blocked: false });
  });

  // Honest Recommendation Reason & Feedback Undo
  // Original Audio Discovery, Saved Audio, Creative References & Playback Preferences
  app.get('/api/v1/motion/:postId/audio', (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId;
    const post = store.posts.find((p) => p.id === req.params.postId);
    if (!post || !serverCanViewPost(store, viewerId, post)) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Motion clip not found.' });
      return;
    }
    const audioId = `aud_${post.id}`;
    const settings = store.postSettingsById[post.id];
    const saved = viewerId ? (store.savedAudioByUser[viewerId] ?? []).includes(audioId) : false;
    res.json({
      id: audioId,
      title: `Original audio — @${post.author.username}`,
      creatorId: post.author.id,
      creatorUsername: post.author.username,
      creatorDisplayName: post.author.displayName,
      artworkUrl: post.media[0]?.posterUrl ?? post.media[0]?.previewUrl ?? null,
      durationSec: post.media[0]?.durationSec ?? null,
      isOriginalAudio: true,
      usagePermitted: Boolean(settings?.reuseEnabled),
      savedByViewer: saved,
    });
  });

  app.get('/api/v1/me/saved-audio', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const ids = store.savedAudioByUser[viewerId] ?? [];
    const items = ids
      .map((audioId) => {
        const postId = audioId.replace(/^aud_/, '');
        const post = store.posts.find((p) => p.id === postId);
        if (!post || !serverCanViewPost(store, viewerId, post)) return null;
        return {
          id: audioId,
          title: `Original audio — @${post.author.username}`,
          creatorId: post.author.id,
          creatorUsername: post.author.username,
          creatorDisplayName: post.author.displayName,
          artworkUrl: post.media[0]?.posterUrl ?? post.media[0]?.previewUrl ?? null,
          durationSec: post.media[0]?.durationSec ?? null,
          isOriginalAudio: true,
          usagePermitted: Boolean(store.postSettingsById[post.id]?.reuseEnabled),
          savedByViewer: true,
        };
      })
      .filter(Boolean);
    res.json(items);
  });

  app.put('/api/v1/me/saved-audio/:audioId', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const audioId = String(req.params.audioId);
    const postId = audioId.replace(/^aud_/, '');
    const post = store.posts.find((p) => p.id === postId);
    if (!post || !serverCanViewPost(store, viewerId, post)) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Audio not found or unavailable.' });
      return;
    }
    const list = new Set(store.savedAudioByUser[viewerId] ?? []);
    list.add(audioId);
    store.savedAudioByUser[viewerId] = Array.from(list);
    persist();
    res.json({ audioId, saved: true });
  });

  app.delete('/api/v1/me/saved-audio/:audioId', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const audioId = String(req.params.audioId);
    store.savedAudioByUser[viewerId] = (store.savedAudioByUser[viewerId] ?? []).filter(
      (id) => id !== audioId,
    );
    persist();
    res.json({ audioId, saved: false });
  });

  app.get('/api/v1/me/creative-references', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const ids = store.creativeRefsByUser[viewerId] ?? [];
    const items = ids
      .map((postId) => {
        const post = store.posts.find((p) => p.id === postId);
        if (!post || !serverCanViewPost(store, viewerId, post)) return null;
        return hydratePostForViewer(store, viewerId, post);
      })
      .filter(Boolean);
    res.json(items);
  });

  app.put('/api/v1/me/creative-references/:postId', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const postId = String(req.params.postId);
    const post = store.posts.find((p) => p.id === postId);
    if (!post || !serverCanViewPost(store, viewerId, post)) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Post not found or unavailable.' });
      return;
    }
    const list = new Set(store.creativeRefsByUser[viewerId] ?? []);
    list.add(postId);
    store.creativeRefsByUser[viewerId] = Array.from(list);
    persist();
    res.json({ postId, saved: true });
  });

  app.delete('/api/v1/me/creative-references/:postId', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const postId = String(req.params.postId);
    store.creativeRefsByUser[viewerId] = (store.creativeRefsByUser[viewerId] ?? []).filter(
      (id) => id !== postId,
    );
    persist();
    res.json({ postId, saved: false });
  });

  app.get('/api/v1/me/playback-preferences', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    res.json(store.playbackPrefsByUser[viewerId] ?? { speed: 1, loop: true, quality: 'auto' });
  });

  app.patch('/api/v1/me/playback-preferences', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const schema = z
      .object({
        speed: PlaybackSpeedSchema.optional(),
        loop: z.boolean().optional(),
        quality: VideoQualitySchema.optional(),
      })
      .strict();
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: 'Invalid playback preferences' });
      return;
    }
    const prev = store.playbackPrefsByUser[viewerId] ?? {
      speed: 1 as const,
      loop: true,
      quality: 'auto' as const,
    };
    const next = { ...prev, ...parsed.data };
    store.playbackPrefsByUser[viewerId] = next;
    persist();
    res.json(next);
  });

  app.get('/api/v1/posts/:postId/recommendation-reason', (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId;
    const post = store.posts.find((p) => p.id === req.params.postId);
    if (!post || !serverCanViewPost(store, viewerId, post)) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Post not found.' });
      return;
    }
    const following = viewerId ? store.followingByUser[viewerId] ?? [] : [];
    const viewer = viewerId ? store.users.find((u) => u.id === viewerId) : null;
    const prefs = viewerId ? store.recPreferencesByUser[viewerId] : undefined;
    if (following.includes(post.author.id)) {
      res.json({ code: 'following', label: `You follow @${post.author.username}.` });
      return;
    }
    if (
      (prefs?.interestedTopics ?? []).includes(post.category) ||
      (viewer?.interests ?? []).includes(post.category)
    ) {
      res.json({ code: 'interest_match', label: `Matches your selected topic: ${post.category.replace('-', ' ')}.` });
      return;
    }
    res.json({
      code: 'fresh_original',
      label: 'Recent public post shown because it is newly published.',
    });
  });

  app.post('/api/v1/posts/:postId/recommendation-feedback', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const postId = String(req.params.postId);
    const schema = z
      .object({
        type: z.enum(['not_interested', 'hide', 'more_like_this']),
        reason: RecommendationFeedbackReasonSchema.optional(),
      })
      .strict();
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: 'Invalid recommendation feedback' });
      return;
    }
    store.recFeedback.push({
      userId: viewerId,
      postId,
      type: parsed.data.type,
      reason: parsed.data.reason,
      createdAt: new Date().toISOString(),
    });
    if (parsed.data.type === 'hide' || parsed.data.type === 'not_interested') {
      const hidden = store.hiddenByUser[viewerId] ?? new Set<string>();
      hidden.add(postId);
      store.hiddenByUser[viewerId] = hidden;
    }
    persist();
    res.status(201).json({ ok: true });
  });

  app.delete('/api/v1/posts/:postId/recommendation-feedback', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const postId = String(req.params.postId);
    store.recFeedback = store.recFeedback.filter(
      (f) => !(f.userId === viewerId && f.postId === postId),
    );
    store.hiddenByUser[viewerId]?.delete(postId);
    persist();
    res.status(204).end();
  });

  app.get('/api/v1/me/recommendation-preferences', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    res.json(
      store.recPreferencesByUser[viewerId] ?? {
        allowInterestSignals: true,
        defaultFeedMode: 'for-you',
        interestedTopics: [],
        avoidedTopics: [],
        lastResetAt: null,
      },
    );
  });

  app.patch('/api/v1/me/recommendation-preferences', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const schema = z
      .object({
        allowInterestSignals: z.boolean().optional(),
        defaultFeedMode: z.enum(['for-you', 'following']).optional(),
        interestedTopics: z.array(InterestCategorySchema).max(8).optional(),
        avoidedTopics: z.array(InterestCategorySchema).max(8).optional(),
      })
      .strict();
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: 'Invalid recommendation preferences' });
      return;
    }
    const prev = store.recPreferencesByUser[viewerId] ?? {
      allowInterestSignals: true,
      defaultFeedMode: 'for-you' as const,
      interestedTopics: [] as InterestCategory[],
      avoidedTopics: [] as InterestCategory[],
      lastResetAt: null,
    };
    const next = {
      ...prev,
      ...parsed.data,
    };
    store.recPreferencesByUser[viewerId] = next;
    persist();
    res.json(next);
  });

  app.post('/api/v1/me/recommendation-preferences/reset', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const ts = new Date().toISOString();
    store.recPreferencesByUser[viewerId] = {
      allowInterestSignals: true,
      defaultFeedMode: 'for-you',
      interestedTopics: [],
      avoidedTopics: [],
      lastResetAt: ts,
    };
    store.recFeedback = store.recFeedback.filter((f) => f.userId !== viewerId);
    recordAudit(store, viewerId, 'recommendations.reset');
    persist();
    res.json({ resetAt: ts });
  });

  app.get('/api/v1/safety/appeals', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    res.json(store.appeals.filter((a) => a.appellantId === viewerId));
  });

  app.post('/api/v1/safety/appeals', requireAuth, activeGuard, reportRateLimiter, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const schema = z
      .object({
        targetType: z.enum(['post', 'account']),
        targetId: z.string().min(1).max(120),
        reason: z.string().trim().min(10).max(600),
      })
      .strict();
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: parsed.error.issues[0]?.message ?? 'Invalid appeal payload' });
      return;
    }
    const appeal = {
      id: `apl_${Date.now()}`,
      appellantId: viewerId,
      targetType: parsed.data.targetType,
      targetId: parsed.data.targetId,
      status: 'submitted' as const,
      reason: sanitizeText(parsed.data.reason),
      createdAt: new Date().toISOString(),
    };
    store.appeals.unshift(appeal);
    recordAudit(store, viewerId, `safety.appeal:${appeal.targetId}`);
    persist();
    res.status(201).json(appeal);
  });

  app.get('/api/v1/recommendations/preferences', requireAuth, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    res.json(
      store.recPreferencesByUser[viewerId] ?? {
        allowInterestSignals: true,
        defaultFeedMode: 'for-you',
        interestedTopics: [],
        avoidedTopics: [],
        lastResetAt: null,
      },
    );
  });

  app.patch('/api/v1/recommendations/preferences', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const schema = z
      .object({
        allowInterestSignals: z.boolean().optional(),
        defaultFeedMode: z.enum(['for-you', 'following']).optional(),
      })
      .strict();
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: parsed.error.issues[0]?.message ?? 'Invalid preferences payload' });
      return;
    }
    const prev = store.recPreferencesByUser[viewerId] ?? {
      allowInterestSignals: true,
      defaultFeedMode: 'for-you' as const,
      interestedTopics: [] as InterestCategory[],
      avoidedTopics: [] as InterestCategory[],
      lastResetAt: null,
    };
    const next = {
      ...prev,
      allowInterestSignals: parsed.data.allowInterestSignals ?? prev.allowInterestSignals,
      defaultFeedMode: parsed.data.defaultFeedMode ?? prev.defaultFeedMode,
    };
    store.recPreferencesByUser[viewerId] = next;
    persist();
    res.json(next);
  });

  app.post('/api/v1/recommendations/feedback', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const schema = z
      .object({
        postId: z.string().min(1),
        type: z.enum(['not_interested', 'hide', 'more_like_this']),
      })
      .strict();
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: 'Invalid feedback payload' });
      return;
    }
    store.recFeedback.push({
      userId: viewerId,
      postId: parsed.data.postId,
      type: parsed.data.type,
      createdAt: new Date().toISOString(),
    });
    res.status(201).json({ ok: true });
  });

  app.post('/api/v1/recommendations/reset', requireAuth, activeGuard, (req, res) => {
    const viewerId = (req as AuthenticatedRequest).viewerId!;
    const ts = new Date().toISOString();
    const prev = store.recPreferencesByUser[viewerId] ?? {
      allowInterestSignals: true,
      defaultFeedMode: 'for-you' as const,
      interestedTopics: [] as InterestCategory[],
      avoidedTopics: [] as InterestCategory[],
      lastResetAt: null,
    };
    store.recPreferencesByUser[viewerId] = {
      ...prev,
      interestedTopics: [],
      avoidedTopics: [],
      lastResetAt: ts,
    };
    store.recFeedback = store.recFeedback.filter((f) => f.userId !== viewerId);
    recordAudit(store, viewerId, 'recommendations.reset');
    persist();
    res.json(ts);
  });

  app.get('/api/v1/admin/moderation/reports', requireRole(['moderator', 'admin']), (_req, res) => {
    res.json({ items: store.reports, total: store.reports.length });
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

  app.use(safeErrorHandler);

  return app;
}
