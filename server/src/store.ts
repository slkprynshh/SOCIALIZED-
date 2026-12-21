import bcrypt from 'bcryptjs';
import type {
  CommentItem,
  CreatorInsights,
  InterestCategory,
  ModerationAppeal,
  MuteScope,
  NotificationItem,
  PlaybackPreferences,
  PostItem,
  PostSettings,
  PostStudioInsights,
  RecommendationFeedbackReason,
  ReportReason,
  ReportStatus,
  StyliqPillar,
  UserProfile,
} from '../../src/contracts/index';
import {
  INITIAL_COMMENTS,
  INITIAL_NOTIFICATIONS,
  INITIAL_POSTS,
  INITIAL_USERS,
  makeAvatarSvg,
} from '../../src/services/mock/mockData';
import { calculateAgeYears, sanitizeText } from '../../src/lib/format';

export interface ScopedNotification extends NotificationItem {
  recipientId: string;
}

export interface ScopedAppeal extends ModerationAppeal {
  appellantId: string;
}

export interface ServerStore {
  users: UserProfile[];
  posts: PostItem[];
  comments: Record<string, CommentItem[]>;
  notifications: ScopedNotification[];
  followingByUser: Record<string, string[]>;
  followRequestsToUser: Record<string, string[]>;
  blockedByUser: Record<string, string[]>;
  mutedByUser: Record<string, string[]>;
  likesByPost: Record<string, Set<string>>;
  savesByUser: Record<string, Set<string>>;
  hiddenByUser: Record<string, Set<string>>;
  reports: Array<{
    id: string;
    reporterId: string;
    targetType: 'post' | 'account';
    targetId: string;
    reason: ReportReason;
    details: string;
    status: ReportStatus;
    createdAt: string;
  }>;
  appeals: ScopedAppeal[];
  auditLog: Array<{ id: string; actorId: string | null; action: string; createdAt: string }>;
  tokens: Record<string, string>;
  passwordHashes: Record<string, string>;
  rolesByUser: Record<string, 'user' | 'moderator' | 'admin'>;
  accountStatusByUser: Record<string, 'active' | 'suspended' | 'deleted'>;
  uploadSessions: Record<
    string,
    {
      ownerId: string;
      storageKey: string;
      mimeType: string;
      sizeBytes: number;
      status: 'pending' | 'processing' | 'ready';
      exifStripped: boolean;
      scanStatus: 'pending' | 'clean' | 'quarantined';
    }
  >;
  recPreferencesByUser: Record<
    string,
    {
      allowInterestSignals: boolean;
      defaultFeedMode: 'for-you' | 'following';
      interestedTopics: InterestCategory[];
      avoidedTopics: InterestCategory[];
      lastResetAt: string | null;
    }
  >;
  recFeedback: Array<{
    userId: string;
    postId: string;
    type: 'not_interested' | 'hide' | 'more_like_this';
    reason?: RecommendationFeedbackReason;
    createdAt: string;
  }>;
  muteScopeByUser: Record<string, Record<string, MuteScope>>;
  savedAudioByUser: Record<string, string[]>;
  creativeRefsByUser: Record<string, string[]>;
  playbackPrefsByUser: Record<string, PlaybackPreferences>;
  postSettingsById: Record<string, PostSettings>;
}

export function createInitialServerStore(): ServerStore {
  const likesByPost: Record<string, Set<string>> = {};
  const savesByUser: Record<string, Set<string>> = { usr_aarav: new Set(['post_02']) };
  for (const post of INITIAL_POSTS) {
    likesByPost[post.id] = new Set();
    if (post.viewerState.liked) {
      likesByPost[post.id]!.add('usr_aarav');
    }
  }

  return {
    users: structuredClone(INITIAL_USERS),
    posts: structuredClone(INITIAL_POSTS).map((p) => ({
      ...p,
      viewerState: { ...p.viewerState, liked: false, saved: false, hidden: false },
    })),
    comments: structuredClone(INITIAL_COMMENTS),
    notifications: structuredClone(INITIAL_NOTIFICATIONS).map((n) => ({
      ...n,
      recipientId: 'usr_aarav',
    })),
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
    likesByPost,
    savesByUser,
    hiddenByUser: {},
    reports: [],
    appeals: [],
    auditLog: [],
    tokens: {
      mock_session_aarav: 'usr_aarav',
      mock_session_ananya: 'usr_ananya',
      mock_session_kabir: 'usr_kabir',
      mock_session_meera: 'usr_meera',
    },
    passwordHashes: Object.fromEntries(
      INITIAL_USERS.map((u) => [u.id, bcrypt.hashSync('password123', 6)]),
    ),
    rolesByUser: {
      usr_aarav: 'user',
      usr_ananya: 'user',
      usr_kabir: 'user',
      usr_meera: 'moderator',
    },
    accountStatusByUser: {
      usr_aarav: 'active',
      usr_ananya: 'active',
      usr_kabir: 'active',
      usr_meera: 'active',
    },
    uploadSessions: {},
    recPreferencesByUser: {},
    recFeedback: [],
    muteScopeByUser: {},
    savedAudioByUser: {},
    creativeRefsByUser: {},
    playbackPrefsByUser: {},
    postSettingsById: {},
  };
}

export function getOrCreatePostSettings(store: ServerStore, post: PostItem): PostSettings {
  const existing = store.postSettingsById[post.id];
  if (existing) {
    return { ...existing, visibility: post.visibility };
  }
  const fresh: PostSettings = {
    postId: post.id,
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
  store.postSettingsById[post.id] = fresh;
  return fresh;
}

export function isPostArchived(store: ServerStore, postId: string): boolean {
  return Boolean(store.postSettingsById[postId]?.archivedAt);
}

/**
 * Authoritative server-side visibility function matching schema.sql can_view(viewer, post).
 */
export function serverCanViewPost(
  store: ServerStore,
  viewerId: string | null,
  post: PostItem,
): boolean {
  if (post.viewerState.unavailableReason === 'deleted') return false;
  if (post.viewerState.unavailableReason === 'restricted') return false;

  const author = store.users.find((u) => u.id === post.author.id);
  if (!author) return false;

  // Archived posts are hidden from everyone except their owner (in Archive view)
  if (isPostArchived(store, post.id)) {
    return viewerId === post.author.id;
  }

  if (!viewerId) {
    return post.visibility === 'public' && author.privacy === 'public';
  }
  if (post.author.id === viewerId) return true;

  const viewerBlocks = store.blockedByUser[viewerId] ?? [];
  const authorBlocks = store.blockedByUser[post.author.id] ?? [];
  if (viewerBlocks.includes(post.author.id) || authorBlocks.includes(viewerId)) {
    return false;
  }

  if (post.visibility === 'private') return false;

  if (author.privacy === 'private' || post.visibility === 'followers') {
    const following = store.followingByUser[viewerId] ?? [];
    return following.includes(post.author.id);
  }

  return true;
}

export function hydratePostForViewer(
  store: ServerStore,
  viewerId: string | null,
  post: PostItem,
): PostItem {
  const liked = viewerId ? store.likesByPost[post.id]?.has(viewerId) ?? false : false;
  const saved = viewerId ? store.savesByUser[viewerId]?.has(post.id) ?? false : false;
  const hidden = viewerId ? store.hiddenByUser[viewerId]?.has(post.id) ?? false : false;
  const canView = serverCanViewPost(store, viewerId, post);
  const settings = store.postSettingsById[post.id];
  const isOwner = viewerId === post.author.id;

  return {
    ...post,
    locationLabel: settings?.hideLocation && !isOwner ? undefined : post.locationLabel,
    counters: {
      ...post.counters,
      likes: settings && !settings.showLikeCount && !isOwner ? 0 : post.counters.likes,
      shares: settings && !settings.showShareCount && !isOwner ? 0 : post.counters.shares,
    },
    viewerState: {
      liked,
      saved,
      hidden,
      canView,
      unavailableReason: canView ? null : 'restricted',
    },
    settingsSummary: {
      commentsEnabled: settings?.commentsEnabled ?? true,
      showLikeCount: settings?.showLikeCount ?? true,
      showShareCount: settings?.showShareCount ?? true,
      reuseEnabled: settings?.reuseEnabled ?? false,
      archivedAt: settings?.archivedAt ?? null,
      pinnedAt: settings?.pinnedAt ?? null,
      pinPosition: settings?.pinPosition ?? null,
      coverMediaId: settings?.coverMediaId ?? post.media[0]?.id ?? null,
    },
  };
}

export function buildPostStudioInsights(post: PostItem): PostStudioInsights {
  const hasViews = typeof post.counters.views === 'number';
  return {
    postId: post.id,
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
}

export function recordAudit(store: ServerStore, actorId: string | null, action: string): void {
  store.auditLog.push({
    id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    actorId,
    action,
    createdAt: new Date().toISOString(),
  });
}

export function createUserFromSignUp(
  store: ServerStore,
  dateOfBirth: string,
): { token: string; user: UserProfile } {
  const age = calculateAgeYears(dateOfBirth);
  if (age < 18) {
    throw new Error('Access denied: Project X is restricted to verified adults aged 18 and above.');
  }
  const id = `usr_${Date.now()}`;
  const user: UserProfile = {
    id,
    username: `member_${id.slice(-5)}`,
    displayName: 'New Member',
    bio: '',
    avatarUrl: makeAvatarSvg('SX', '#B39765'),
    city: '',
    privacy: 'public',
    // SEC-005: Self-reported DOB is NOT independent verification; requires approved provider confirmation
    ageVerificationStatus: 'pending',
    interests: [],
    followersCount: 0,
    followingCount: 0,
    postsCount: 0,
    createdAt: new Date().toISOString(),
    isVerifiedCreator: false,
    dpdpConsentAcceptedAt: new Date().toISOString(),
    onboardingCompleted: false,
  };
  const token = `session_${id}_${Math.random().toString(36).slice(2, 8)}`;
  store.users.push(user);
  store.tokens[token] = id;
  store.accountStatusByUser[id] = 'active';
  recordAudit(store, id, 'auth.signup_age_pending');
  return { token, user };
}

export function buildCreatorInsights(store: ServerStore, userId: string): CreatorInsights {
  const myPosts = store.posts.filter((p) => p.author.id === userId);
  const genuineInteractions = myPosts.reduce(
    (sum, p) => sum + p.counters.likes + p.counters.comments + p.counters.shares,
    0,
  );
  const savesCount = myPosts.reduce((sum, p) => sum + p.counters.saves, 0);
  const qualifiedViews = myPosts.reduce(
    (sum, p) => sum + (p.counters.views ?? p.counters.likes * 12),
    0,
  );
  return {
    periodLabel: 'Last 30 days',
    qualifiedViews,
    genuineInteractions,
    savesCount,
    // SEC-009: Never return fabricated watch completion or follower growth figures
    avgWatchCompletionPct: null,
    followerGrowthNet: null,
    dataStatus: 'insufficient_data',
    monetizationStatus: 'phase_6_locked',
    monetizationNotice:
      'Monetization & payouts remain locked until Phase 6 legal, tax, fraud, and payment provider approvals.',
  };
}

export function createServerPost(
  store: ServerStore,
  author: UserProfile,
  params: {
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
  },
): PostItem {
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
            exifStripped: false,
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
            exifStripped: false,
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
    counters: {
      likes: 0,
      comments: 0,
      saves: 0,
      shares: 0,
      views: resolvedKind === 'motion' ? 0 : undefined,
    },
    viewerState: { liked: false, saved: false, hidden: false, canView: true, unavailableReason: null },
    recommendationReason: { code: 'fresh_original', label: 'Published moments ago' },
  };
  store.posts.unshift(post);
  store.likesByPost[post.id] = new Set();
  author.postsCount += 1;
  recordAudit(store, author.id, `content.publish:${post.id}`);
  return post;
}
