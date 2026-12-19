import type {
  CommentItem,
  CreatorInsights,
  InterestCategory,
  ModerationAppeal,
  NotificationItem,
  OnboardingProfileInput,
  PostItem,
  ProcessingStatus,
  RelationshipState,
  ReportReason,
  SignedUploadSession,
  SignInInput,
  SignUpInput,
  UserProfile,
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
  reports: Array<{ id: string; targetType: 'post' | 'account'; targetId: string; reason: ReportReason; details: string; createdAt: string }>;
  appeals: ModerationAppeal[];
  settingsByUser: Record<string, UserSettings>;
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
    kind: 'photo' | 'motion';
    caption: string;
    locationLabel?: string;
    category: InterestCategory;
    visibility: 'public' | 'followers' | 'private';
    altText: string;
    previewUrl: string;
    aspectRatio: number;
    durationSec?: number;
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

    const post: PostItem = {
      id: `post_${Date.now()}`,
      author: {
        id: author.id,
        username: author.username,
        displayName: author.displayName,
        avatarUrl: author.avatarUrl,
        privacy: author.privacy,
        city: author.city,
        isVerifiedCreator: author.isVerifiedCreator,
      },
      kind: params.kind,
      caption: sanitizeText(params.caption),
      locationLabel: params.locationLabel ? sanitizeText(params.locationLabel) : undefined,
      hashtags,
      category: params.category,
      media: [
        {
          id: `med_${Date.now()}`,
          kind: params.kind === 'motion' ? 'video' : 'image',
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
      ],
      visibility: params.visibility,
      contentWarning: null,
      createdAt: new Date().toISOString(),
      counters: { likes: 0, comments: 0, saves: 0, shares: 0, views: params.kind === 'motion' ? 0 : undefined },
      viewerState: { liked: false, saved: false, hidden: false, canView: true, unavailableReason: null },
      recommendationReason: { code: 'fresh_original', label: 'Published moments ago' },
    };

    db.posts.unshift(post);
    author.postsCount += 1;
    saveDb(db);
    params.onStageChange?.('published');
    return post;
  },

  async submitReport(
    targetType: 'post' | 'account',
    targetId: string,
    reason: ReportReason,
    details: string,
  ): Promise<void> {
    await delay(80);
    const db = loadDb();
    db.reports.push({
      id: `rep_${Date.now()}`,
      targetType,
      targetId,
      reason,
      details: sanitizeText(details),
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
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
