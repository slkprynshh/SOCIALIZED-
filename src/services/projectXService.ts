import { isMockBackend } from '@/config/env';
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
} from '@/contracts';
import { useAppStore } from '@/stores/appStore';
import { apiRequest, type RequestOptions } from './api/client';
import { mockBackend } from './mock/mockBackend';

function withAuth(token?: string | null, extra: Omit<RequestOptions, 'token'> = {}): RequestOptions {
  const store = useAppStore.getState();
  return {
    ...extra,
    token: token !== undefined ? token : store.sessionToken,
    onSessionExpired: () => {
      useAppStore.getState().setSession(null, null);
      useAppStore.getState().pushToast('warning', 'Session expired. Please sign in again.');
    },
  };
}

export const projectXService = {
  signIn(input: SignInInput) {
    if (isMockBackend) return mockBackend.signIn(input);
    return apiRequest<{ token: string; user: UserProfile }>('/api/v1/auth/sign-in', {
      method: 'POST',
      body: input,
    });
  },

  signUp(input: SignUpInput) {
    if (isMockBackend) return mockBackend.signUp(input);
    return apiRequest<{ token: string; user: UserProfile }>('/api/v1/auth/sign-up', {
      method: 'POST',
      body: input,
    });
  },

  completeOnboarding(userId: string, data: OnboardingProfileInput, token?: string | null) {
    if (isMockBackend) return mockBackend.completeOnboarding(userId, data);
    return apiRequest<UserProfile>(
      '/api/v1/profiles/me/onboarding',
      withAuth(token, { method: 'POST', body: data }),
    );
  },

  getCurrentUser(userId: string | null, token?: string | null) {
    if (isMockBackend) return mockBackend.getCurrentUser(userId);
    return apiRequest<UserProfile | null>('/api/v1/auth/me', withAuth(token));
  },

  getProfileByUsername(viewerId: string | null, username: string, token?: string | null) {
    if (isMockBackend) return mockBackend.getProfileByUsername(viewerId, username);
    return apiRequest<{
      profile: UserProfile;
      relationship: RelationshipState;
      posts: PostItem[];
      savedPosts: PostItem[];
    } | null>(`/api/v1/profiles/${encodeURIComponent(username)}`, withAuth(token));
  },

  updateProfile(
    userId: string,
    patch: Partial<Pick<UserProfile, 'displayName' | 'bio' | 'city' | 'privacy' | 'interests'>>,
    token?: string | null,
  ) {
    if (isMockBackend) return mockBackend.updateProfile(userId, patch);
    return apiRequest<UserProfile>(
      '/api/v1/profiles/me',
      withAuth(token, { method: 'PATCH', body: patch }),
    );
  },

  getFeed(
    params: {
      viewerId: string | null;
      mode: 'for-you' | 'following';
      cursor?: string | null;
      limit?: number;
    },
    signal?: AbortSignal,
    token?: string | null,
  ) {
    if (isMockBackend) return mockBackend.getFeed(params);
    const search = new URLSearchParams({ mode: params.mode, limit: String(params.limit ?? 10) });
    if (params.cursor) search.set('cursor', params.cursor);
    return apiRequest<{
      items: PostItem[];
      nextCursor: string | null;
      hasMore: boolean;
      serverTimestamp: string;
    }>(`/api/v1/feed?${search.toString()}`, withAuth(token, { signal }));
  },

  getMotionFeed(viewerId: string | null, signal?: AbortSignal, token?: string | null) {
    if (isMockBackend) return mockBackend.getMotionFeed(viewerId);
    return apiRequest<PostItem[]>('/api/v1/feed/motion', withAuth(token, { signal }));
  },

  searchExplore(
    params: {
      viewerId: string | null;
      query: string;
      category?: InterestCategory | 'all';
      filter?: 'all' | 'posts' | 'creators' | 'motion';
    },
    signal?: AbortSignal,
    token?: string | null,
  ) {
    if (isMockBackend) return mockBackend.searchExplore(params);
    const search = new URLSearchParams({ q: params.query });
    if (params.category) search.set('category', params.category);
    if (params.filter) search.set('filter', params.filter);
    return apiRequest<{ posts: PostItem[]; creators: UserProfile[]; hashtags: string[] }>(
      `/api/v1/explore/search?${search.toString()}`,
      withAuth(token, { signal }),
    );
  },

  toggleLike(postId: string, token?: string | null) {
    if (isMockBackend) return mockBackend.toggleLike(postId);
    return apiRequest<PostItem>(
      `/api/v1/posts/${encodeURIComponent(postId)}/like`,
      withAuth(token, { method: 'POST' }),
    );
  },

  toggleSave(postId: string, token?: string | null) {
    if (isMockBackend) return mockBackend.toggleSave(postId);
    return apiRequest<PostItem>(
      `/api/v1/posts/${encodeURIComponent(postId)}/save`,
      withAuth(token, { method: 'POST' }),
    );
  },

  incrementShare(postId: string, token?: string | null) {
    if (isMockBackend) return mockBackend.incrementShare(postId);
    return apiRequest<PostItem>(
      `/api/v1/posts/${encodeURIComponent(postId)}/share`,
      withAuth(token, { method: 'POST' }),
    );
  },

  hidePost(postId: string, token?: string | null) {
    if (isMockBackend) return mockBackend.hidePost(postId);
    return apiRequest<void>(
      `/api/v1/posts/${encodeURIComponent(postId)}/hide`,
      withAuth(token, { method: 'POST' }),
    );
  },

  getComments(postId: string, signal?: AbortSignal, token?: string | null) {
    if (isMockBackend) return mockBackend.getComments(postId);
    return apiRequest<CommentItem[]>(
      `/api/v1/posts/${encodeURIComponent(postId)}/comments`,
      withAuth(token, { signal }),
    );
  },

  addComment(viewerId: string, postId: string, body: string, token?: string | null) {
    if (isMockBackend) return mockBackend.addComment(viewerId, postId, body);
    return apiRequest<CommentItem>(
      `/api/v1/posts/${encodeURIComponent(postId)}/comments`,
      withAuth(token, { method: 'POST', body: { body } }),
    );
  },

  toggleFollow(viewerId: string, targetUserId: string, token?: string | null) {
    if (isMockBackend) return mockBackend.toggleFollow(viewerId, targetUserId);
    return apiRequest<RelationshipState>(
      `/api/v1/graph/follow/${encodeURIComponent(targetUserId)}`,
      withAuth(token, { method: 'POST' }),
    );
  },

  toggleBlock(viewerId: string, targetUserId: string, token?: string | null) {
    if (isMockBackend) return mockBackend.toggleBlock(viewerId, targetUserId);
    return apiRequest<boolean>(
      `/api/v1/graph/block/${encodeURIComponent(targetUserId)}`,
      withAuth(token, { method: 'POST' }),
    );
  },

  toggleMute(viewerId: string, targetUserId: string, token?: string | null) {
    if (isMockBackend) return mockBackend.toggleMute(viewerId, targetUserId);
    return apiRequest<boolean>(
      `/api/v1/graph/mute/${encodeURIComponent(targetUserId)}`,
      withAuth(token, { method: 'POST' }),
    );
  },

  getNotifications(token?: string | null) {
    if (isMockBackend) return mockBackend.getNotifications();
    return apiRequest<NotificationItem[]>('/api/v1/notifications', withAuth(token));
  },

  markAllNotificationsRead(token?: string | null) {
    if (isMockBackend) return mockBackend.markAllNotificationsRead();
    return apiRequest<NotificationItem[]>(
      '/api/v1/notifications/read-all',
      withAuth(token, { method: 'POST' }),
    );
  },

  respondFollowRequest(
    viewerId: string,
    notificationId: string,
    actorId: string,
    decision: 'accept' | 'decline',
    token?: string | null,
  ) {
    if (isMockBackend) {
      return mockBackend.respondFollowRequest(viewerId, notificationId, actorId, decision);
    }
    return apiRequest<NotificationItem[]>(
      `/api/v1/graph/follow-requests/${encodeURIComponent(actorId)}/${decision}`,
      withAuth(token, { method: 'POST' }),
    );
  },

  requestSignedUpload(filename: string, sizeBytes: number, token?: string | null) {
    if (isMockBackend) return mockBackend.requestSignedUpload(filename, sizeBytes);
    return apiRequest<SignedUploadSession>(
      '/api/v1/media/signed-upload',
      withAuth(token, { method: 'POST', body: { filename, sizeBytes } }),
    );
  },

  async publishPost(
    params: {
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
    },
    token?: string | null,
  ) {
    if (isMockBackend) return mockBackend.publishPost(params);
    params.onStageChange?.('queued');
    const created = await apiRequest<PostItem>(
      '/api/v1/posts',
      withAuth(token, {
        method: 'POST',
        body: {
          kind: params.kind,
          caption: params.caption,
          locationLabel: params.locationLabel,
          category: params.category,
          visibility: params.visibility,
          altText: params.altText,
          previewUrl: params.previewUrl,
          aspectRatio: params.aspectRatio,
          durationSec: params.durationSec,
        },
      }),
    );
    params.onStageChange?.('published');
    return created;
  },

  submitReport(
    targetType: 'post' | 'account',
    targetId: string,
    reason: ReportReason,
    details: string,
    token?: string | null,
  ) {
    if (isMockBackend) return mockBackend.submitReport(targetType, targetId, reason, details);
    return apiRequest<void>(
      '/api/v1/safety/reports',
      withAuth(token, {
        method: 'POST',
        body: { targetType, targetId, reason, details },
      }),
    );
  },

  submitAppeal(targetType: 'post' | 'account', targetId: string, reason: string, token?: string | null) {
    if (isMockBackend) return mockBackend.submitAppeal(targetType, targetId, reason);
    return apiRequest<ModerationAppeal>(
      '/api/v1/safety/appeals',
      withAuth(token, { method: 'POST', body: { targetType, targetId, reason } }),
    );
  },

  getAppeals(token?: string | null) {
    if (isMockBackend) return mockBackend.getAppeals();
    return apiRequest<ModerationAppeal[]>('/api/v1/safety/appeals', withAuth(token));
  },

  resetRecommendations(userId: string, token?: string | null) {
    if (isMockBackend) return mockBackend.resetRecommendations(userId);
    return apiRequest<string>('/api/v1/recommendations/reset', withAuth(token, { method: 'POST' }));
  },

  getBlockedAndMuted(viewerId: string, token?: string | null) {
    if (isMockBackend) return mockBackend.getBlockedAndMuted(viewerId);
    return apiRequest<{ blocked: UserProfile[]; muted: UserProfile[] }>(
      '/api/v1/graph/safety-lists',
      withAuth(token),
    );
  },

  exportPersonalData(userId: string, token?: string | null) {
    if (isMockBackend) return mockBackend.exportPersonalData(userId);
    return apiRequest<string>('/api/v1/compliance/export', withAuth(token, { method: 'POST' }));
  },

  deleteAccount(userId: string, token?: string | null) {
    if (isMockBackend) return mockBackend.deleteAccount(userId);
    return apiRequest<void>('/api/v1/compliance/account', withAuth(token, { method: 'DELETE' }));
  },

  getCreatorInsights(userId: string, token?: string | null) {
    if (isMockBackend) return mockBackend.getCreatorInsights(userId);
    return apiRequest<CreatorInsights>('/api/v1/analytics/creator-insights', withAuth(token));
  },
};
