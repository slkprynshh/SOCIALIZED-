import type {
  AudioInfo,
  CommentItem,
  CoverCrop,
  CreatorInsights,
  InterestCategory,
  ModerationAppeal,
  MuteScope,
  NotificationItem,
  OnboardingProfileInput,
  PlaybackPreferences,
  PostItem,
  PostSettings,
  PostStudioInsights,
  PostVisibility,
  ProcessingStatus,
  RecommendationFeedbackReason,
  RecommendationPreferences,
  RelationshipState,
  ReportReason,
  ReportStatus,
  SignedUploadSession,
  SignInInput,
  SignUpInput,
  StyliqPillar,
  UserProfile,
  UserReportSummary,
  UserSettings,
} from '@/contracts';
import { calculateAgeYears, sanitizeText } from '@/lib/format';
import {
  INITIAL_COMMENTS,
  INITIAL_NOTIFICATIONS,
  INITIAL_POSTS,
  INITIAL_SETTINGS,
  INITIAL_USERS,
  makeAvatarSvg,
} from './mockData';

const STORAGE_KEY = 'project_x_mock_db_v1';

interface MockDbState {
  users: UserProfile[];
  posts: PostItem[];
  comments: Record<string, CommentItem[]>;
  notifications: NotificationItem[];
  followingByUser: Record<string, string[]>;
  followRequestsToUser: Record<string, string[]>;
  blockedByUser: Record<string, string[]>;
  mutedByUser: Record<string, string[]>;
  reports: Array<{ id: string; reporterId?: string; targetType: 'post' | 'account'; targetId: string; reason: ReportReason; details: string; status?: ReportStatus; createdAt: string }>;
  appeals: ModerationAppeal[];
  settingsByUser: Record<string, UserSettings>;
  postSettingsById?: Record<string, PostSettings>;
  muteScopeByUser?: Record<string, Record<string, MuteScope>>;
  recPreferencesByUser?: Record<string, RecommendationPreferences>;
  recFeedback?: Array<{ userId: string; postId: string; type: 'not_interested' | 'hide' | 'more_like_this'; reason?: RecommendationFeedbackReason; createdAt: string }>;
  savedAudioByUser?: Record<string, string[]>;
  creativeRefsByUser?: Record<string, string[]>;
  playbackPrefsByUser?: Record<string, PlaybackPreferences>;
  recommendationResetAt: string | null;
}

function createSeedDb(): MockDbState {
  return {
    users: structuredClone(INITIAL_USERS),
    posts: structuredClone(INITIAL_POSTS),
    comments: structuredClone(INITIAL_COMMENTS),
    notifications: structuredClone(INITIAL_NOTIFICATIONS),
    followingByUser: {
      usr_aarav: ['usr_ananya', 'usr_kabir'],
      usr_ananya: ['usr_aarav', 'usr_meera'],
      usr_kabir: ['usr_aarav'],
      usr_meera: ['usr_ananya'],
    },
    followRequestsToUser: {
      usr_aarav: ['usr_meera'],
      usr_kabir: [],
    },
    blockedByUser: {},
    mutedByUser: {},
    reports: [],
    appeals: [],
    settingsByUser: {
      usr_aarav: structuredClone(INITIAL_SETTINGS),
    },
    postSettingsById: {},
    recommendationResetAt: null,
  };
}

function loadDb(): MockDbState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedDb();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    return JSON.parse(raw) as MockDbState;
  } catch {
    return createSeedDb();
  }
}

function saveDb(db: MockDbState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

/**
 * Single authoritative visibility check mirrored from Blueprint Rule:
 * "One can_view(viewer, post) function drives feeds, search, profiles, API and media access."
 */
export function canViewPost(db: MockDbState, viewerId: string | null, post: PostItem): boolean {
  if (post.viewerState.unavailableReason === 'deleted') return false;
  if (post.viewerState.unavailableReason === 'restricted') return false;
  if (!viewerId) {
    return post.visibility === 'public' && post.author.privacy === 'public';
  }
  if (post.author.id === viewerId) return true;

  const viewerBlocks = db.blockedByUser[viewerId] ?? [];
  const authorBlocks = db.blockedByUser[post.author.id] ?? [];
  if (viewerBlocks.includes(post.author.id) || authorBlocks.includes(viewerId)) {
    return false;
  }

  if (post.visibility === 'private') return false;

  const authorProfile = db.users.find((u) => u.id === post.author.id);
  const isPrivateAccount = authorProfile?.privacy === 'private' || post.author.privacy === 'private';

  if (isPrivateAccount || post.visibility === 'followers') {
    const following = db.followingByUser[viewerId] ?? [];
    return following.includes(post.author.id);
  }

  return true;
}

const delay = (ms = 80) => new Promise((resolve) => setTimeout(resolve, ms));

export const mockBackend = {
  resetDemoState(): void {
    const seed = createSeedDb();
    saveDb(seed);
  },

  async signIn(input: SignInInput): Promise<{ token: string; user: UserProfile }> {
    await delay(110);
    const db = loadDb();
    const idLower = input.identifier.trim().toLowerCase();
    const found =
      db.users.find((u) => u.username.toLowerCase() === idLower) ?? db.users[0]!;
    return { token: `mock_session_${found.id}`, user: found };
  },

  async signUp(input: SignUpInput): Promise<{ token: string; user: UserProfile }> {
    await delay(140);
    const age = calculateAgeYears(input.dateOfBirth);
    if (age < 18) {
      throw new Error(
        'Access denied: Project X is restricted to verified adults aged 18 and above.',
      );
    }

    const db = loadDb();
    const id = `usr_${Date.now()}`;
    const newUser: UserProfile = {
      id,
      username: `member_${id.slice(-5)}`,
      displayName: 'New Member',
      bio: '',
      avatarUrl: makeAvatarSvg('PX', '#B83A14'),
      city: '',
      privacy: 'public',
      ageVerificationStatus: 'verified_18_plus',
      interests: [],
      followersCount: 0,
      followingCount: 0,
      postsCount: 0,
      createdAt: new Date().toISOString(),
      isVerifiedCreator: false,
      dpdpConsentAcceptedAt: new Date().toISOString(),
      onboardingCompleted: false,
    };
    db.users.push(newUser);
    db.settingsByUser[id] = structuredClone(INITIAL_SETTINGS);
    saveDb(db);
    return { token: `mock_session_${id}`, user: newUser };
  },

  async completeOnboarding(userId: string, data: OnboardingProfileInput): Promise<UserProfile> {
    await delay(100);
    const db = loadDb();
    const usernameTaken = db.users.some(
      (u) => u.id !== userId && u.username.toLowerCase() === data.username.toLowerCase(),
    );
    if (usernameTaken) {
      throw new Error('That username is already taken.');
    }
    const idx = db.users.findIndex((u) => u.id === userId);
    if (idx === -1) throw new Error('Account not found');
    const existing = db.users[idx]!;
    const updated: UserProfile = {
      ...existing,
      username: data.username,
      displayName: sanitizeText(data.displayName),
      bio: sanitizeText(data.bio ?? ''),
      city: sanitizeText(data.city ?? ''),
      privacy: data.privacy,
      interests: data.interests,
      onboardingCompleted: true,
    };
    db.users[idx] = updated;
    saveDb(db);
    return updated;
  },

  async getCurrentUser(userId: string | null): Promise<UserProfile | null> {
    await delay(50);
    if (!userId) return null;
    const db = loadDb();
    return db.users.find((u) => u.id === userId) ?? null;
  },

  async getProfileByUsername(
    viewerId: string | null,
    username: string,
  ): Promise<{
    profile: UserProfile;
    relationship: RelationshipState;
    posts: PostItem[];
    savedPosts: PostItem[];
  } | null> {
    await delay(80);
    const db = loadDb();
    const profile = db.users.find((u) => u.username.toLowerCase() === username.toLowerCase());
    if (!profile) return null;

    const following = viewerId ? db.followingByUser[viewerId] ?? [] : [];
    const viewerBlocks = viewerId ? db.blockedByUser[viewerId] ?? [] : [];
    const viewerMutes = viewerId ? db.mutedByUser[viewerId] ?? [] : [];
    const pendingToTarget = viewerId
      ? (db.followRequestsToUser[profile.id] ?? []).includes(viewerId)
      : false;
    const targetFollowsViewer = viewerId
      ? (db.followingByUser[profile.id] ?? []).includes(viewerId)
      : false;

    const relationship: RelationshipState = {
      isFollowing: following.includes(profile.id),
      hasPendingFollowRequest: pendingToTarget,
      isFollowedBy: targetFollowsViewer,
      isBlocked: viewerBlocks.includes(profile.id),
      isMuted: viewerMutes.includes(profile.id),
    };

    const posts = db.posts
      .filter((p) => p.author.id === profile.id && canViewPost(db, viewerId, p))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const isOwner = viewerId === profile.id;
    const savedPosts = isOwner
      ? db.posts.filter((p) => p.viewerState.saved && canViewPost(db, viewerId, p))
      : [];

    return { profile, relationship, posts, savedPosts };
  },

  async updateProfile(
    userId: string,
    patch: Partial<Pick<UserProfile, 'displayName' | 'bio' | 'city' | 'privacy' | 'interests'>>,
  ): Promise<UserProfile> {
    await delay(90);
    const db = loadDb();
    const idx = db.users.findIndex((u) => u.id === userId);
    if (idx === -1) throw new Error('User not found');
    const prev = db.users[idx]!;
    const next: UserProfile = {
      ...prev,
      displayName: patch.displayName !== undefined ? sanitizeText(patch.displayName) : prev.displayName,
      bio: patch.bio !== undefined ? sanitizeText(patch.bio) : prev.bio,
      city: patch.city !== undefined ? sanitizeText(patch.city) : prev.city,
      privacy: patch.privacy ?? prev.privacy,
      interests: patch.interests ?? prev.interests,
    };
    db.users[idx] = next;
    db.posts = db.posts.map((p) =>
      p.author.id === userId
        ? {
            ...p,
            author: {
              ...p.author,
              displayName: next.displayName,
              privacy: next.privacy,
              city: next.city,
            },
          }
        : p,
    );
    saveDb(db);
    return next;
  },

  async getFeed(params: {
    viewerId: string | null;
    mode: 'for-you' | 'following';
    cursor?: string | null;
    limit?: number;
  }): Promise<{ items: PostItem[]; nextCursor: string | null; hasMore: boolean; serverTimestamp: string }> {
    await delay(90);
    const db = loadDb();
    const limit = params.limit ?? 4;
    const viewerId = params.viewerId;
    const following = viewerId ? db.followingByUser[viewerId] ?? [] : [];
    const muted = viewerId ? db.mutedByUser[viewerId] ?? [] : [];

    let visible = db.posts.filter(
      (p) =>
        canViewPost(db, viewerId, p) &&
        !p.viewerState.hidden &&
        !muted.includes(p.author.id),
    );

    if (params.mode === 'following') {
      visible = visible
        .filter((p) => p.author.id === viewerId || following.includes(p.author.id))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } else {
      const viewer = viewerId ? db.users.find((u) => u.id === viewerId) : null;
      const interests = viewer?.interests ?? [];
      // Safety & privacy filters already ran above; transparent weighted sort (freshness + relationship + interest)
      visible = [...visible].sort((a, b) => {
        const score = (post: PostItem) => {
          const ageHours = Math.max(1, (Date.now() - new Date(post.createdAt).getTime()) / 3600000);
          const freshness = 100 / ageHours;
          const relationship = following.includes(post.author.id) ? 35 : 0;
          const interest = interests.includes(post.category) ? 25 : 0;
          return freshness + relationship + interest;
        };
        return score(b) - score(a);
      });
    }

    const offset = params.cursor ? Number.parseInt(params.cursor, 10) || 0 : 0;
    const pageItems = visible.slice(offset, offset + limit);
    const nextOffset = offset + pageItems.length;
    const hasMore = nextOffset < visible.length;

    return {
      items: pageItems,
      nextCursor: hasMore ? String(nextOffset) : null,
      hasMore,
      serverTimestamp: new Date().toISOString(),
    };
  },

  async getMotionFeed(viewerId: string | null): Promise<PostItem[]> {
    await delay(80);
    const db = loadDb();
    const muted = viewerId ? db.mutedByUser[viewerId] ?? [] : [];
    return db.posts.filter(
      (p) =>
        p.kind === 'motion' &&
        canViewPost(db, viewerId, p) &&
        !p.viewerState.hidden &&
        !muted.includes(p.author.id),
    );
  },

  async searchExplore(params: {
    viewerId: string | null;
    query: string;
    category?: InterestCategory | 'all';
    filter?: 'all' | 'posts' | 'creators' | 'motion';
  }): Promise<{ posts: PostItem[]; creators: UserProfile[]; hashtags: string[] }> {
    await delay(90);
    const db = loadDb();
    const q = params.query.trim().toLowerCase();
    const viewerBlocks = params.viewerId ? db.blockedByUser[params.viewerId] ?? [] : [];

    const visiblePosts = db.posts.filter((p) => canViewPost(db, params.viewerId, p) && !p.viewerState.hidden);

    const posts = visiblePosts.filter((p) => {
      if (params.category && params.category !== 'all' && p.category !== params.category) {
        return false;
      }
      if (params.filter === 'motion' && p.kind !== 'motion') return false;
      if (params.filter === 'creators') return false;
      if (!q) return true;
      return (
        p.caption.toLowerCase().includes(q) ||
        p.author.displayName.toLowerCase().includes(q) ||
        p.author.username.toLowerCase().includes(q) ||
        (p.locationLabel?.toLowerCase().includes(q) ?? false) ||
        p.hashtags.some((h) => h.toLowerCase().includes(q))
      );
    });

    const creators = db.users.filter((u) => {
      if (viewerBlocks.includes(u.id)) return false;
      if (params.filter === 'posts' || params.filter === 'motion') return false;
      if (!q) return true;
      return (
        u.username.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        (u.city?.toLowerCase().includes(q) ?? false) ||
        u.bio.toLowerCase().includes(q)
      );
    });

    const tagSet = new Set<string>();
    for (const post of visiblePosts) {
      for (const tag of post.hashtags) {
        if (!q || tag.toLowerCase().includes(q)) tagSet.add(tag);
      }
    }

    return { posts, creators, hashtags: Array.from(tagSet).slice(0, 12) };
  },

  async toggleLike(postId: string): Promise<PostItem> {
    await delay(50);
    const db = loadDb();
    const idx = db.posts.findIndex((p) => p.id === postId);
    if (idx === -1) throw new Error('Post not found');
    const post = db.posts[idx]!;
    const liked = !post.viewerState.liked;
    const updated: PostItem = {
      ...post,
      counters: {
        ...post.counters,
        likes: Math.max(0, post.counters.likes + (liked ? 1 : -1)),
      },
      viewerState: { ...post.viewerState, liked },
    };
    db.posts[idx] = updated;
    saveDb(db);
    return updated;
  },

  async toggleSave(postId: string): Promise<PostItem> {
    await delay(50);
    const db = loadDb();
    const idx = db.posts.findIndex((p) => p.id === postId);
    if (idx === -1) throw new Error('Post not found');
    const post = db.posts[idx]!;
    const saved = !post.viewerState.saved;
    const updated: PostItem = {
      ...post,
      counters: {
        ...post.counters,
        saves: Math.max(0, post.counters.saves + (saved ? 1 : -1)),
      },
      viewerState: { ...post.viewerState, saved },
    };
    db.posts[idx] = updated;
    saveDb(db);
    return updated;
  },

  async incrementShare(postId: string): Promise<PostItem> {
    await delay(40);
    const db = loadDb();
    const idx = db.posts.findIndex((p) => p.id === postId);
    if (idx === -1) throw new Error('Post not found');
    const post = db.posts[idx]!;
    const updated: PostItem = {
      ...post,
      counters: { ...post.counters, shares: post.counters.shares + 1 },
    };
    db.posts[idx] = updated;
    saveDb(db);
    return updated;
  },

  async hidePost(postId: string): Promise<void> {
    await delay(40);
    const db = loadDb();
    db.posts = db.posts.map((p) =>
      p.id === postId ? { ...p, viewerState: { ...p.viewerState, hidden: true } } : p,
    );
    saveDb(db);
  },

  async getComments(postId: string): Promise<CommentItem[]> {
    await delay(60);
    const db = loadDb();
    return db.comments[postId] ?? [];
  },

  async addComment(viewerId: string, postId: string, body: string): Promise<CommentItem> {
    await delay(70);
    const db = loadDb();
    const author = db.users.find((u) => u.id === viewerId);
    if (!author) throw new Error('Sign in required');
    const clean = sanitizeText(body);
    if (!clean) throw new Error('Comment cannot be empty');

    const comment: CommentItem = {
      id: `cmt_${Date.now()}`,
      postId,
      author: {
        id: author.id,
        username: author.username,
        displayName: author.displayName,
        avatarUrl: author.avatarUrl,
      },
      body: clean,
      createdAt: new Date().toISOString(),
    };
    db.comments[postId] = [...(db.comments[postId] ?? []), comment];
    db.posts = db.posts.map((p) =>
      p.id === postId
        ? { ...p, counters: { ...p.counters, comments: p.counters.comments + 1 } }
        : p,
    );
    saveDb(db);
    return comment;
  },

  async toggleFollow(viewerId: string, targetUserId: string): Promise<RelationshipState> {
    await delay(70);
    const db = loadDb();
    const target = db.users.find((u) => u.id === targetUserId);
    if (!target) throw new Error('User not found');

    const following = new Set(db.followingByUser[viewerId] ?? []);
    const pending = new Set(db.followRequestsToUser[targetUserId] ?? []);

    if (following.has(targetUserId)) {
      following.delete(targetUserId);
      target.followersCount = Math.max(0, target.followersCount - 1);
      const viewer = db.users.find((u) => u.id === viewerId);
      if (viewer) viewer.followingCount = Math.max(0, viewer.followingCount - 1);
    } else if (pending.has(viewerId)) {
      pending.delete(viewerId);
    } else if (target.privacy === 'private') {
      pending.add(viewerId);
    } else {
      following.add(targetUserId);
      target.followersCount += 1;
      const viewer = db.users.find((u) => u.id === viewerId);
      if (viewer) viewer.followingCount += 1;
    }

    db.followingByUser[viewerId] = Array.from(following);
    db.followRequestsToUser[targetUserId] = Array.from(pending);
    saveDb(db);

    return {
      isFollowing: following.has(targetUserId),
      hasPendingFollowRequest: pending.has(viewerId),
      isFollowedBy: (db.followingByUser[targetUserId] ?? []).includes(viewerId),
      isBlocked: (db.blockedByUser[viewerId] ?? []).includes(targetUserId),
      isMuted: (db.mutedByUser[viewerId] ?? []).includes(targetUserId),
    };
  },

  async toggleBlock(viewerId: string, targetUserId: string): Promise<boolean> {
    await delay(70);
    const db = loadDb();
    const blocked = new Set(db.blockedByUser[viewerId] ?? []);
    const willBlock = !blocked.has(targetUserId);
    if (willBlock) {
      blocked.add(targetUserId);
      db.followingByUser[viewerId] = (db.followingByUser[viewerId] ?? []).filter(
        (id) => id !== targetUserId,
      );
      db.followingByUser[targetUserId] = (db.followingByUser[targetUserId] ?? []).filter(
        (id) => id !== viewerId,
      );
    } else {
      blocked.delete(targetUserId);
    }
    db.blockedByUser[viewerId] = Array.from(blocked);
    saveDb(db);
    return willBlock;
  },

  async toggleMute(viewerId: string, targetUserId: string): Promise<boolean> {
    await delay(60);
    const db = loadDb();
    const muted = new Set(db.mutedByUser[viewerId] ?? []);
    const willMute = !muted.has(targetUserId);
    if (willMute) muted.add(targetUserId);
    else muted.delete(targetUserId);
    db.mutedByUser[viewerId] = Array.from(muted);
    saveDb(db);
    return willMute;
  },

  async getNotifications(): Promise<NotificationItem[]> {
    await delay(60);
    const db = loadDb();
    return db.notifications;
  },

  async markAllNotificationsRead(): Promise<NotificationItem[]> {
    await delay(50);
    const db = loadDb();
    db.notifications = db.notifications.map((n) => ({ ...n, read: true }));
    saveDb(db);
    return db.notifications;
  },

  async respondFollowRequest(
    viewerId: string,
    notificationId: string,
    actorId: string,
    decision: 'accept' | 'decline',
  ): Promise<NotificationItem[]> {
    await delay(80);
    const db = loadDb();
    db.followRequestsToUser[viewerId] = (db.followRequestsToUser[viewerId] ?? []).filter(
      (id) => id !== actorId,
    );
    if (decision === 'accept') {
      const actorFollowing = new Set(db.followingByUser[actorId] ?? []);
      if (!actorFollowing.has(viewerId)) {
        actorFollowing.add(viewerId);
        db.followingByUser[actorId] = Array.from(actorFollowing);
        const viewer = db.users.find((u) => u.id === viewerId);
        const actor = db.users.find((u) => u.id === actorId);
        if (viewer) viewer.followersCount += 1;
        if (actor) actor.followingCount += 1;
      }
    }
    db.notifications = db.notifications.map((n) =>
      n.id === notificationId
        ? {
            ...n,
            type: decision === 'accept' ? 'new_follower' : 'safety_update',
            summary:
              decision === 'accept'
                ? 'Follow request accepted'
                : 'Follow request declined',
            read: true,
            actionableFollowRequestId: null,
          }
        : n,
    );
    saveDb(db);
    return db.notifications;
  },

  async requestSignedUpload(filename: string, sizeBytes: number): Promise<SignedUploadSession> {
    await delay(80);
    return {
      uploadId: `upl_${Date.now()}`,
      signedUrl: `https://mock-r2.projectx.local/uploads/${encodeURIComponent(filename)}`,
      storageKey: `media/raw/${Date.now()}_${filename}`,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      maxBytes: Math.max(sizeBytes, 80 * 1024 * 1024),
      chunkSizeBytes: 512 * 1024,
    };
  },

  async publishPost(params: {
    authorId: string;
    kind: 'photo' | 'motion' | 'carousel';
    caption: string;
    locationLabel?: string;
    category: InterestCategory;
    pillar?: StyliqPillar;
    visibility: 'public' | 'followers' | 'private';
    altText: string;
    previewUrl: string;
    aspectRatio: number;
    durationSec?: number;
    mediaItems?: Array<{
      previewUrl: string;
      aspectRatio: number;
      altText?: string;
      kind?: 'image' | 'video';
      durationSec?: number;
    }>;
    onStageChange?: (stage: ProcessingStatus) => void;
  }): Promise<PostItem> {
    const stages: ProcessingStatus[] = ['queued', 'scanning_malware', 'stripping_exif', 'transcoding'];
    for (const stage of stages) {
      params.onStageChange?.(stage);
      await delay(140);
    }

    const db = loadDb();
    const author = db.users.find((u) => u.id === params.authorId);
    if (!author) throw new Error('Account not found');

    const hashtags = Array.from(
      new Set(
        (params.caption.match(/#[a-zA-Z0-9_]+/g) ?? []).map((h) => h.slice(1).toLowerCase()),
      ),
    );

    const nowTs = Date.now();
    const normalizedMedia =
      params.mediaItems && params.mediaItems.length > 0
        ? params.mediaItems.map((item, idx) => {
            const ratio = item.aspectRatio || params.aspectRatio || 1;
            const isVideo = item.kind === 'video' || params.kind === 'motion';
            return {
              id: `med_${nowTs}_${idx}`,
              kind: isVideo ? ('video' as const) : ('image' as const),
              aspectRatio: ratio,
              width: 900,
              height: Math.round(900 / ratio),
              altText: sanitizeText(item.altText || params.altText),
              previewUrl: item.previewUrl,
              posterUrl: isVideo ? item.previewUrl : undefined,
              durationSec: item.durationSec ?? params.durationSec,
              variants: [],
              exifStripped: true,
              signedExpiresAt: null,
            };
          })
        : [
            {
              id: `med_${nowTs}`,
              kind: params.kind === 'motion' ? ('video' as const) : ('image' as const),
              aspectRatio: params.aspectRatio || 1,
              width: 900,
              height: Math.round(900 / (params.aspectRatio || 1)),
              altText: sanitizeText(params.altText),
              previewUrl: params.previewUrl,
              posterUrl: params.kind === 'motion' ? params.previewUrl : undefined,
              durationSec: params.durationSec,
              variants: [],
              exifStripped: true,
              signedExpiresAt: null,
            },
          ];

    const resolvedKind: PostItem['kind'] =
      params.kind === 'motion'
        ? 'motion'
        : normalizedMedia.length > 1
          ? 'carousel'
          : 'photo';

    const post: PostItem = {
      id: `post_${nowTs}`,
      author: {
        id: author.id,
        username: author.username,
        displayName: author.displayName,
        avatarUrl: author.avatarUrl,
        privacy: author.privacy,
        city: author.city,
        isVerifiedCreator: author.isVerifiedCreator,
      },
      kind: resolvedKind,
      caption: sanitizeText(params.caption),
      locationLabel: params.locationLabel ? sanitizeText(params.locationLabel) : undefined,
      hashtags,
      category: params.category,
      pillar: params.pillar,
      media: normalizedMedia,
      visibility: params.visibility,
      contentWarning: null,
      createdAt: new Date().toISOString(),
      counters: { likes: 0, comments: 0, saves: 0, shares: 0, views: resolvedKind === 'motion' ? 0 : undefined },
      viewerState: { liked: false, saved: false, hidden: false, canView: true, unavailableReason: null },
      recommendationReason: { code: 'fresh_original', label: 'Published moments ago' },
    };

    db.posts.unshift(post);
    author.postsCount += 1;
    saveDb(db);
    params.onStageChange?.('published');
    return post;
  },

  async updatePostCategory(
    viewerId: string,
    postId: string,
    pillar: StyliqPillar,
    category?: InterestCategory,
  ): Promise<PostItem> {
    await delay(50);
    const db = loadDb();
    const idx = db.posts.findIndex((p) => p.id === postId);
    if (idx === -1) throw new Error('Post not found');
    const post = db.posts[idx]!;
    if (post.author.id !== viewerId) {
      throw new Error('You can only update your own posts.');
    }
    const updated: PostItem = {
      ...post,
      pillar,
      category: category ?? post.category,
    };
    db.posts[idx] = updated;
    saveDb(db);
    return updated;
  },

  async getPostSettings(viewerId: string, postId: string): Promise<PostSettings> {
    await delay(50);
    const db = loadDb();
    const post = db.posts.find((p) => p.id === postId);
    if (!post) throw new Error('Post not found');
    if (post.author.id !== viewerId) throw new Error('Only the post owner can view settings.');
    const existing = db.postSettingsById?.[postId];
    if (existing) return { ...existing, visibility: post.visibility };
    const fresh: PostSettings = {
      postId,
      visibility: post.visibility,
      commentsEnabled: true,
      showLikeCount: true,
      showShareCount: true,
      reuseEnabled: false,
      hideLocation: false,
      hideFromDiscovery: false,
      archivedAt: null,
      pinnedAt: null,
      pinPosition: null,
      coverMediaId: post.media[0]?.id ?? null,
      coverCrop: null,
      updatedAt: post.createdAt,
    };
    db.postSettingsById = { ...(db.postSettingsById ?? {}), [postId]: fresh };
    saveDb(db);
    return fresh;
  },

  async updatePostSettings(
    viewerId: string,
    postId: string,
    patch: Partial<
      Pick<
        PostSettings,
        | 'visibility'
        | 'commentsEnabled'
        | 'showLikeCount'
        | 'showShareCount'
        | 'reuseEnabled'
        | 'hideLocation'
        | 'hideFromDiscovery'
      >
    >,
  ): Promise<PostSettings> {
    await delay(60);
    const db = loadDb();
    const idx = db.posts.findIndex((p) => p.id === postId);
    if (idx === -1) throw new Error('Post not found');
    const post = db.posts[idx]!;
    if (post.author.id !== viewerId) throw new Error('Only the post owner can update settings.');
    const current = db.postSettingsById?.[postId] ?? {
      postId,
      visibility: post.visibility,
      commentsEnabled: true,
      showLikeCount: true,
      showShareCount: true,
      reuseEnabled: false,
      hideLocation: false,
      hideFromDiscovery: false,
      archivedAt: null,
      pinnedAt: null,
      pinPosition: null,
      coverMediaId: post.media[0]?.id ?? null,
      coverCrop: null,
      updatedAt: post.createdAt,
    };
    if (patch.visibility) post.visibility = patch.visibility;
    const next: PostSettings = {
      ...current,
      ...patch,
      visibility: post.visibility,
      updatedAt: new Date().toISOString(),
    };
    db.postSettingsById = { ...(db.postSettingsById ?? {}), [postId]: next };
    db.posts[idx] = {
      ...post,
      settingsSummary: {
        commentsEnabled: next.commentsEnabled,
        showLikeCount: next.showLikeCount,
        showShareCount: next.showShareCount,
        reuseEnabled: next.reuseEnabled,
        archivedAt: next.archivedAt,
        pinnedAt: next.pinnedAt,
        pinPosition: next.pinPosition,
        coverMediaId: next.coverMediaId,
      },
    };
    saveDb(db);
    return next;
  },

  async updatePostDetails(
    viewerId: string,
    postId: string,
    patch: {
      caption?: string;
      locationLabel?: string | null;
      altText?: string;
      pillar?: StyliqPillar;
      category?: InterestCategory;
      visibility?: PostVisibility;
    },
  ): Promise<PostItem> {
    await delay(60);
    const db = loadDb();
    const idx = db.posts.findIndex((p) => p.id === postId);
    if (idx === -1) throw new Error('Post not found');
    const post = db.posts[idx]!;
    if (post.author.id !== viewerId) throw new Error('Only the post owner can edit this post.');
    const nextCaption = patch.caption !== undefined ? sanitizeText(patch.caption) : post.caption;
    const nextMedia = [...post.media];
    if (patch.altText !== undefined && nextMedia[0]) {
      nextMedia[0] = { ...nextMedia[0], altText: sanitizeText(patch.altText) };
    }
    const updated: PostItem = {
      ...post,
      caption: nextCaption,
      hashtags:
        patch.caption !== undefined
          ? Array.from(
              new Set(
                (nextCaption.match(/#[a-zA-Z0-9_]+/g) ?? []).map((h) => h.slice(1).toLowerCase()),
              ),
            )
          : post.hashtags,
      locationLabel:
        patch.locationLabel !== undefined
          ? patch.locationLabel
            ? sanitizeText(patch.locationLabel)
            : undefined
          : post.locationLabel,
      media: nextMedia,
      pillar: patch.pillar ?? post.pillar,
      category: patch.category ?? post.category,
      visibility: patch.visibility ?? post.visibility,
    };
    db.posts[idx] = updated;
    saveDb(db);
    return updated;
  },

  async archivePost(viewerId: string, postId: string): Promise<PostItem> {
    await delay(60);
    const db = loadDb();
    const idx = db.posts.findIndex((p) => p.id === postId);
    if (idx === -1) throw new Error('Post not found');
    const post = db.posts[idx]!;
    if (post.author.id !== viewerId) throw new Error('Only the post owner can archive.');
    const nowIso = new Date().toISOString();
    const prev = db.postSettingsById?.[postId] ?? {
      postId,
      visibility: post.visibility,
      commentsEnabled: true,
      showLikeCount: true,
      showShareCount: true,
      reuseEnabled: false,
      hideLocation: false,
      hideFromDiscovery: false,
      archivedAt: null,
      pinnedAt: null,
      pinPosition: null,
      coverMediaId: post.media[0]?.id ?? null,
      coverCrop: null,
      updatedAt: nowIso,
    };
    const next: PostSettings = { ...prev, archivedAt: nowIso, pinnedAt: null, pinPosition: null, updatedAt: nowIso };
    db.postSettingsById = { ...(db.postSettingsById ?? {}), [postId]: next };
    const updated: PostItem = {
      ...post,
      settingsSummary: {
        commentsEnabled: next.commentsEnabled,
        showLikeCount: next.showLikeCount,
        showShareCount: next.showShareCount,
        reuseEnabled: next.reuseEnabled,
        archivedAt: next.archivedAt,
        pinnedAt: null,
        pinPosition: null,
        coverMediaId: next.coverMediaId,
      },
    };
    db.posts[idx] = updated;
    saveDb(db);
    return updated;
  },

  async restorePost(viewerId: string, postId: string): Promise<PostItem> {
    await delay(60);
    const db = loadDb();
    const idx = db.posts.findIndex((p) => p.id === postId);
    if (idx === -1) throw new Error('Post not found');
    const post = db.posts[idx]!;
    if (post.author.id !== viewerId) throw new Error('Only the post owner can restore.');
    const prev = db.postSettingsById?.[postId];
    if (prev) {
      const next: PostSettings = { ...prev, archivedAt: null, updatedAt: new Date().toISOString() };
      db.postSettingsById = { ...(db.postSettingsById ?? {}), [postId]: next };
      db.posts[idx] = {
        ...post,
        settingsSummary: {
          commentsEnabled: next.commentsEnabled,
          showLikeCount: next.showLikeCount,
          showShareCount: next.showShareCount,
          reuseEnabled: next.reuseEnabled,
          archivedAt: null,
          pinnedAt: next.pinnedAt,
          pinPosition: next.pinPosition,
          coverMediaId: next.coverMediaId,
        },
      };
      saveDb(db);
      return db.posts[idx]!;
    }
    return post;
  },

  async getArchivedPosts(viewerId: string): Promise<PostItem[]> {
    await delay(50);
    const db = loadDb();
    return db.posts.filter(
      (p) => p.author.id === viewerId && Boolean(db.postSettingsById?.[p.id]?.archivedAt),
    );
  },

  async setPostPin(viewerId: string, postId: string, pinned: boolean): Promise<PostItem> {
    await delay(50);
    const db = loadDb();
    const idx = db.posts.findIndex((p) => p.id === postId);
    if (idx === -1) throw new Error('Post not found');
    const post = db.posts[idx]!;
    if (post.author.id !== viewerId) throw new Error('Only the post owner can pin.');
    const prev = db.postSettingsById?.[postId] ?? {
      postId,
      visibility: post.visibility,
      commentsEnabled: true,
      showLikeCount: true,
      showShareCount: true,
      reuseEnabled: false,
      hideLocation: false,
      hideFromDiscovery: false,
      archivedAt: null,
      pinnedAt: null,
      pinPosition: null,
      coverMediaId: post.media[0]?.id ?? null,
      coverCrop: null,
      updatedAt: new Date().toISOString(),
    };
    const pinnedCount = db.posts.filter(
      (p) => p.author.id === viewerId && Boolean(db.postSettingsById?.[p.id]?.pinnedAt),
    ).length;
    if (pinned && !prev.pinnedAt && pinnedCount >= 3) {
      throw new Error('You can pin up to 3 posts on your profile.');
    }
    const next: PostSettings = {
      ...prev,
      pinnedAt: pinned ? prev.pinnedAt ?? new Date().toISOString() : null,
      pinPosition: pinned ? prev.pinPosition ?? ((pinnedCount + 1) as 1 | 2 | 3) : null,
      updatedAt: new Date().toISOString(),
    };
    db.postSettingsById = { ...(db.postSettingsById ?? {}), [postId]: next };
    db.posts[idx] = {
      ...post,
      settingsSummary: {
        commentsEnabled: next.commentsEnabled,
        showLikeCount: next.showLikeCount,
        showShareCount: next.showShareCount,
        reuseEnabled: next.reuseEnabled,
        archivedAt: next.archivedAt,
        pinnedAt: next.pinnedAt,
        pinPosition: next.pinPosition,
        coverMediaId: next.coverMediaId,
      },
    };
    saveDb(db);
    return db.posts[idx]!;
  },

  async updatePostCover(
    viewerId: string,
    postId: string,
    patch: { coverMediaId?: string; coverCrop?: CoverCrop },
  ): Promise<PostSettings> {
    await delay(50);
    const db = loadDb();
    const post = db.posts.find((p) => p.id === postId);
    if (!post) throw new Error('Post not found');
    if (post.author.id !== viewerId) throw new Error('Only the post owner can adjust cover.');
    const prev = db.postSettingsById?.[postId] ?? {
      postId,
      visibility: post.visibility,
      commentsEnabled: true,
      showLikeCount: true,
      showShareCount: true,
      reuseEnabled: false,
      hideLocation: false,
      hideFromDiscovery: false,
      archivedAt: null,
      pinnedAt: null,
      pinPosition: null,
      coverMediaId: post.media[0]?.id ?? null,
      coverCrop: null,
      updatedAt: new Date().toISOString(),
    };
    const next: PostSettings = {
      ...prev,
      coverMediaId: patch.coverMediaId ?? prev.coverMediaId,
      coverCrop: patch.coverCrop ?? prev.coverCrop,
      updatedAt: new Date().toISOString(),
    };
    db.postSettingsById = { ...(db.postSettingsById ?? {}), [postId]: next };
    saveDb(db);
    return next;
  },

  async getPostInsights(viewerId: string, postId: string): Promise<PostStudioInsights> {
    await delay(50);
    const db = loadDb();
    const post = db.posts.find((p) => p.id === postId);
    if (!post) throw new Error('Post not found');
    if (post.author.id !== viewerId) throw new Error('Only the post owner can view insights.');
    const hasViews = typeof post.counters.views === 'number';
    return {
      postId,
      views: hasViews ? post.counters.views! : null,
      uniqueViewers: null,
      likes: post.counters.likes,
      comments: post.counters.comments,
      shares: post.counters.shares,
      saves: post.counters.saves,
      watchTimeSec: null,
      avgWatchDurationSec: null,
      completionRatePct: null,
      profileVisits: null,
      followersGained: null,
      dataStatus: hasViews ? 'partial' : 'insufficient_data',
    };
  },

  async deletePost(viewerId: string, postId: string): Promise<void> {
    await delay(60);
    const db = loadDb();
    const post = db.posts.find((p) => p.id === postId);
    if (!post) throw new Error('Post not found');
    if (post.author.id !== viewerId) throw new Error('Only the post owner can delete.');
    db.posts = db.posts.filter((p) => p.id !== postId);
    if (db.postSettingsById) delete db.postSettingsById[postId];
    saveDb(db);
  },

  async deleteComment(viewerId: string, commentId: string): Promise<void> {
    await delay(50);
    const db = loadDb();
    for (const [postId, list] of Object.entries(db.comments)) {
      const target = list.find((c) => c.id === commentId);
      if (!target) continue;
      const post = db.posts.find((p) => p.id === postId);
      if (target.author.id !== viewerId && post?.author.id !== viewerId) {
        throw new Error('Unauthorized to delete comment.');
      }
      db.comments[postId] = list.filter((c) => c.id !== commentId);
      if (post) {
        db.posts = db.posts.map((p) =>
          p.id === postId ? { ...p, counters: { ...p.counters, comments: Math.max(0, p.counters.comments - 1) } } : p,
        );
      }
      saveDb(db);
      return;
    }
  },

  async submitReport(
    targetType: 'post' | 'account',
    targetId: string,
    reason: ReportReason,
    details: string,
  ): Promise<UserReportSummary> {
    await delay(80);
    const db = loadDb();
    const record = {
      id: `rep_${Date.now()}`,
      targetType,
      targetId,
      reason,
      details: sanitizeText(details),
      status: 'submitted' as const,
      createdAt: new Date().toISOString(),
    };
    db.reports.unshift(record);
    saveDb(db);
    return {
      id: record.id,
      targetType: record.targetType,
      targetId: record.targetId,
      reason: record.reason,
      status: record.status,
      createdAt: record.createdAt,
    };
  },

  async getMyReports(): Promise<UserReportSummary[]> {
    await delay(50);
    return loadDb().reports.map((r) => ({
      id: r.id,
      targetType: r.targetType,
      targetId: r.targetId,
      reason: r.reason,
      status: r.status ?? 'submitted',
      createdAt: r.createdAt,
    }));
  },

  async submitRecommendationFeedback(
    viewerId: string,
    postId: string,
    type: 'not_interested' | 'hide' | 'more_like_this',
    reason?: RecommendationFeedbackReason,
  ): Promise<void> {
    await delay(50);
    const db = loadDb();
    db.recFeedback = [
      ...(db.recFeedback ?? []),
      { userId: viewerId, postId, type, reason, createdAt: new Date().toISOString() },
    ];
    if (type === 'not_interested' || type === 'hide') {
      db.posts = db.posts.map((p) =>
        p.id === postId ? { ...p, viewerState: { ...p.viewerState, hidden: true } } : p,
      );
    }
    saveDb(db);
  },

  async undoRecommendationFeedback(viewerId: string, postId: string): Promise<void> {
    await delay(40);
    const db = loadDb();
    db.recFeedback = (db.recFeedback ?? []).filter(
      (f) => !(f.userId === viewerId && f.postId === postId),
    );
    db.posts = db.posts.map((p) =>
      p.id === postId ? { ...p, viewerState: { ...p.viewerState, hidden: false } } : p,
    );
    saveDb(db);
  },

  async getRecommendationReason(
    viewerId: string | null,
    postId: string,
  ): Promise<{ code: string; label: string }> {
    await delay(40);
    const db = loadDb();
    const post = db.posts.find((p) => p.id === postId);
    if (!post) throw new Error('Post not found');
    const following = viewerId ? db.followingByUser[viewerId] ?? [] : [];
    const viewer = viewerId ? db.users.find((u) => u.id === viewerId) : null;
    if (following.includes(post.author.id)) {
      return { code: 'following', label: `You follow @${post.author.username}.` };
    }
    if (viewer?.interests.includes(post.category)) {
      return {
        code: 'interest_match',
        label: `Matches your selected topic: ${post.category.replace('-', ' ')}.`,
      };
    }
    return {
      code: 'fresh_original',
      label: 'Recent public post shown because it is newly published.',
    };
  },

  async getRecommendationPreferences(viewerId: string): Promise<RecommendationPreferences> {
    await delay(40);
    const db = loadDb();
    return (
      db.recPreferencesByUser?.[viewerId] ?? {
        allowInterestSignals: true,
        defaultFeedMode: 'for-you',
        interestedTopics: [],
        avoidedTopics: [],
        lastResetAt: null,
      }
    );
  },

  async updateRecommendationPreferences(
    viewerId: string,
    patch: Partial<Omit<RecommendationPreferences, 'lastResetAt'>>,
  ): Promise<RecommendationPreferences> {
    await delay(50);
    const db = loadDb();
    const prev = db.recPreferencesByUser?.[viewerId] ?? {
      allowInterestSignals: true,
      defaultFeedMode: 'for-you' as const,
      interestedTopics: [],
      avoidedTopics: [],
      lastResetAt: null,
    };
    const next: RecommendationPreferences = { ...prev, ...patch };
    db.recPreferencesByUser = { ...(db.recPreferencesByUser ?? {}), [viewerId]: next };
    saveDb(db);
    return next;
  },

  async setMuteWithScope(viewerId: string, targetUserId: string, scope: MuteScope): Promise<void> {
    await delay(50);
    const db = loadDb();
    const muted = new Set(db.mutedByUser[viewerId] ?? []);
    muted.add(targetUserId);
    db.mutedByUser[viewerId] = Array.from(muted);
    db.muteScopeByUser = {
      ...(db.muteScopeByUser ?? {}),
      [viewerId]: { ...(db.muteScopeByUser?.[viewerId] ?? {}), [targetUserId]: scope },
    };
    saveDb(db);
  },

  async unmuteUser(viewerId: string, targetUserId: string): Promise<void> {
    await delay(40);
    const db = loadDb();
    db.mutedByUser[viewerId] = (db.mutedByUser[viewerId] ?? []).filter((id) => id !== targetUserId);
    saveDb(db);
  },

  async setBlocked(viewerId: string, targetUserId: string, blocked: boolean): Promise<void> {
    await delay(50);
    const db = loadDb();
    const set = new Set(db.blockedByUser[viewerId] ?? []);
    if (blocked) {
      set.add(targetUserId);
      db.followingByUser[viewerId] = (db.followingByUser[viewerId] ?? []).filter((id) => id !== targetUserId);
      db.followingByUser[targetUserId] = (db.followingByUser[targetUserId] ?? []).filter((id) => id !== viewerId);
    } else {
      set.delete(targetUserId);
    }
    db.blockedByUser[viewerId] = Array.from(set);
    saveDb(db);
  },

  async authorizeDownload(
    viewerId: string | null,
    postId: string,
  ): Promise<{ authorized: boolean; mediaUrl: string }> {
    await delay(50);
    const db = loadDb();
    const post = db.posts.find((p) => p.id === postId);
    if (!post || !canViewPost(db, viewerId, post)) throw new Error('Post unavailable.');
    if (post.visibility !== 'public' && post.author.id !== viewerId) {
      throw new Error('Downloads are disabled for private or followers-only posts.');
    }
    return { authorized: true, mediaUrl: post.media[0]!.previewUrl };
  },

  async getMotionAudio(viewerId: string | null, postId: string): Promise<AudioInfo> {
    await delay(40);
    const db = loadDb();
    const post = db.posts.find((p) => p.id === postId);
    if (!post || !canViewPost(db, viewerId, post)) throw new Error('Motion clip not found.');
    const audioId = `aud_${post.id}`;
    const saved = viewerId ? (db.savedAudioByUser?.[viewerId] ?? []).includes(audioId) : false;
    return {
      id: audioId,
      title: `Original audio — @${post.author.username}`,
      creatorId: post.author.id,
      creatorUsername: post.author.username,
      creatorDisplayName: post.author.displayName,
      artworkUrl: post.media[0]?.posterUrl ?? post.media[0]?.previewUrl ?? null,
      durationSec: post.media[0]?.durationSec ?? null,
      isOriginalAudio: true,
      usagePermitted: Boolean(db.postSettingsById?.[post.id]?.reuseEnabled),
      savedByViewer: saved,
    };
  },

  async setSavedAudio(viewerId: string, audioId: string, save: boolean): Promise<boolean> {
    await delay(40);
    const db = loadDb();
    const set = new Set(db.savedAudioByUser?.[viewerId] ?? []);
    if (save) set.add(audioId);
    else set.delete(audioId);
    db.savedAudioByUser = { ...(db.savedAudioByUser ?? {}), [viewerId]: Array.from(set) };
    saveDb(db);
    return save;
  },

  async setCreativeReference(viewerId: string, postId: string, save: boolean): Promise<boolean> {
    await delay(40);
    const db = loadDb();
    const set = new Set(db.creativeRefsByUser?.[viewerId] ?? []);
    if (save) set.add(postId);
    else set.delete(postId);
    db.creativeRefsByUser = { ...(db.creativeRefsByUser ?? {}), [viewerId]: Array.from(set) };
    saveDb(db);
    return save;
  },

  async getPlaybackPreferences(viewerId: string): Promise<PlaybackPreferences> {
    await delay(30);
    return loadDb().playbackPrefsByUser?.[viewerId] ?? { speed: 1, loop: true, quality: 'auto' };
  },

  async updatePlaybackPreferences(
    viewerId: string,
    patch: Partial<PlaybackPreferences>,
  ): Promise<PlaybackPreferences> {
    await delay(40);
    const db = loadDb();
    const prev = db.playbackPrefsByUser?.[viewerId] ?? { speed: 1 as const, loop: true, quality: 'auto' as const };
    const next: PlaybackPreferences = { ...prev, ...patch };
    db.playbackPrefsByUser = { ...(db.playbackPrefsByUser ?? {}), [viewerId]: next };
    saveDb(db);
    return next;
  },

  async submitAppeal(targetType: 'post' | 'account', targetId: string, reason: string): Promise<ModerationAppeal> {
    await delay(80);
    const db = loadDb();
    const appeal: ModerationAppeal = {
      id: `apl_${Date.now()}`,
      targetType,
      targetId,
      status: 'submitted',
      reason: sanitizeText(reason),
      createdAt: new Date().toISOString(),
    };
    db.appeals.unshift(appeal);
    saveDb(db);
    return appeal;
  },

  async getAppeals(): Promise<ModerationAppeal[]> {
    await delay(50);
    return loadDb().appeals;
  },

  async resetRecommendations(userId: string): Promise<string> {
    await delay(80);
    const db = loadDb();
    const ts = new Date().toISOString();
    db.recommendationResetAt = ts;
    const settings = db.settingsByUser[userId] ?? structuredClone(INITIAL_SETTINGS);
    settings.recommendations.lastResetAt = ts;
    db.settingsByUser[userId] = settings;
    saveDb(db);
    return ts;
  },

  async getBlockedAndMuted(viewerId: string): Promise<{ blocked: UserProfile[]; muted: UserProfile[] }> {
    await delay(60);
    const db = loadDb();
    const blockedIds = db.blockedByUser[viewerId] ?? [];
    const mutedIds = db.mutedByUser[viewerId] ?? [];
    return {
      blocked: db.users.filter((u) => blockedIds.includes(u.id)),
      muted: db.users.filter((u) => mutedIds.includes(u.id)),
    };
  },

  async exportPersonalData(userId: string): Promise<string> {
    await delay(120);
    const db = loadDb();
    const user = db.users.find((u) => u.id === userId) ?? null;
    const posts = db.posts.filter((p) => p.author.id === userId);
    const payload = {
      exportedAt: new Date().toISOString(),
      compliance: 'DPDP Act Personal Data Export (Development Mock)',
      user,
      posts,
      followingIds: db.followingByUser[userId] ?? [],
      blockedIds: db.blockedByUser[userId] ?? [],
      mutedIds: db.mutedByUser[userId] ?? [],
    };
    return JSON.stringify(payload, null, 2);
  },

  async deleteAccount(userId: string): Promise<void> {
    await delay(140);
    const db = loadDb();
    db.users = db.users.filter((u) => u.id !== userId);
    db.posts = db.posts.filter((p) => p.author.id !== userId);
    delete db.followingByUser[userId];
    delete db.blockedByUser[userId];
    delete db.mutedByUser[userId];
    saveDb(db);
  },

  async getCreatorInsights(userId: string): Promise<CreatorInsights> {
    await delay(80);
    const db = loadDb();
    const myPosts = db.posts.filter((p) => p.author.id === userId);
    const genuineInteractions = myPosts.reduce(
      (sum, p) => sum + p.counters.likes + p.counters.comments + p.counters.shares,
      0,
    );
    const savesCount = myPosts.reduce((sum, p) => sum + p.counters.saves, 0);
    const qualifiedViews = myPosts.reduce((sum, p) => sum + (p.counters.views ?? p.counters.likes * 12), 0);

    return {
      periodLabel: 'Last 30 days',
      qualifiedViews,
      genuineInteractions,
      savesCount,
      avgWatchCompletionPct: null,
      followerGrowthNet: null,
      dataStatus: 'insufficient_data',
      monetizationStatus: 'phase_6_locked',
      monetizationNotice:
        'Monetization & payouts are locked until Phase 6 legal, tax, fraud, and payment provider approvals.',
    };
  },
};
