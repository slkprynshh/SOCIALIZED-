import { isMockBackend } from '@/config/env';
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
  SignedUploadSession,
  SignInInput,
  SignUpInput,
  StyliqPillar,
  UserProfile,
  UserReportSummary,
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
          ...(params.pillar ? { pillar: params.pillar } : {}),
          visibility: params.visibility,
          altText: params.altText,
          previewUrl: params.previewUrl,
          aspectRatio: params.aspectRatio,
          durationSec: params.durationSec,
          ...(params.mediaItems && params.mediaItems.length > 0
            ? { mediaItems: params.mediaItems }
            : {}),
        },
      }),
    );
    params.onStageChange?.('published');
    return created;
  },

  updatePostCategory(
    viewerId: string,
    postId: string,
    pillar: StyliqPillar,
    category?: InterestCategory,
    token?: string | null,
  ) {
    if (isMockBackend) return mockBackend.updatePostCategory(viewerId, postId, pillar, category);
    return apiRequest<PostItem>(
      `/api/v1/posts/${encodeURIComponent(postId)}`,
      withAuth(token, {
        method: 'PATCH',
        body: category ? { pillar, category } : { pillar },
      }),
    );
  },

  getPostSettings(viewerId: string, postId: string, token?: string | null) {
    if (isMockBackend) return mockBackend.getPostSettings(viewerId, postId);
    return apiRequest<PostSettings>(
      `/api/v1/posts/${encodeURIComponent(postId)}/settings`,
      withAuth(token),
    );
  },

  updatePostSettings(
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
    token?: string | null,
  ) {
    if (isMockBackend) return mockBackend.updatePostSettings(viewerId, postId, patch);
    return apiRequest<PostSettings>(
      `/api/v1/posts/${encodeURIComponent(postId)}/settings`,
      withAuth(token, { method: 'PATCH', body: patch }),
    );
  },

  updatePostDetails(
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
    token?: string | null,
  ) {
    if (isMockBackend) return mockBackend.updatePostDetails(viewerId, postId, patch);
    return apiRequest<PostItem>(
      `/api/v1/posts/${encodeURIComponent(postId)}`,
      withAuth(token, { method: 'PATCH', body: patch }),
    );
  },

  archivePost(viewerId: string, postId: string, token?: string | null) {
    if (isMockBackend) return mockBackend.archivePost(viewerId, postId);
    return apiRequest<PostItem>(
      `/api/v1/posts/${encodeURIComponent(postId)}/archive`,
      withAuth(token, { method: 'POST' }),
    );
  },

  restorePost(viewerId: string, postId: string, token?: string | null) {
    if (isMockBackend) return mockBackend.restorePost(viewerId, postId);
    return apiRequest<PostItem>(
      `/api/v1/posts/${encodeURIComponent(postId)}/restore`,
      withAuth(token, { method: 'POST' }),
    );
  },

  getArchivedPosts(viewerId: string, token?: string | null) {
    if (isMockBackend) return mockBackend.getArchivedPosts(viewerId);
    return apiRequest<PostItem[]>('/api/v1/posts/archived', withAuth(token));
  },

  setPostPin(viewerId: string, postId: string, pinned: boolean, token?: string | null) {
    if (isMockBackend) return mockBackend.setPostPin(viewerId, postId, pinned);
    return apiRequest<PostItem>(
      `/api/v1/posts/${encodeURIComponent(postId)}/pin`,
      withAuth(token, { method: pinned ? 'PUT' : 'DELETE' }),
    );
  },

  updatePostCover(
    viewerId: string,
    postId: string,
    patch: { coverMediaId?: string; coverCrop?: CoverCrop },
    token?: string | null,
  ) {
    if (isMockBackend) return mockBackend.updatePostCover(viewerId, postId, patch);
    return apiRequest<PostSettings>(
      `/api/v1/posts/${encodeURIComponent(postId)}/cover`,
      withAuth(token, { method: 'PATCH', body: patch }),
    );
  },

  getPostInsights(viewerId: string, postId: string, token?: string | null) {
    if (isMockBackend) return mockBackend.getPostInsights(viewerId, postId);
    return apiRequest<PostStudioInsights>(
      `/api/v1/posts/${encodeURIComponent(postId)}/insights`,
      withAuth(token),
    );
  },

  deletePost(viewerId: string, postId: string, token?: string | null) {
    if (isMockBackend) return mockBackend.deletePost(viewerId, postId);
    return apiRequest<void>(
      `/api/v1/posts/${encodeURIComponent(postId)}`,
      withAuth(token, { method: 'DELETE' }),
    );
  },

  deleteComment(viewerId: string, commentId: string, token?: string | null) {
    if (isMockBackend) return mockBackend.deleteComment(viewerId, commentId);
    return apiRequest<void>(
      `/api/v1/comments/${encodeURIComponent(commentId)}`,
      withAuth(token, { method: 'DELETE' }),
    );
  },

  submitReport(
    targetType: 'post' | 'account',
    targetId: string,
    reason: ReportReason,
    details: string,
    token?: string | null,
  ) {
    if (isMockBackend) return mockBackend.submitReport(targetType, targetId, reason, details);
    return apiRequest<UserReportSummary>(
      '/api/v1/reports',
      withAuth(token, {
        method: 'POST',
        body: { targetType, targetId, reason, details },
      }),
    );
  },

  getMyReports(token?: string | null) {
    if (isMockBackend) return mockBackend.getMyReports();
    return apiRequest<UserReportSummary[]>('/api/v1/me/reports', withAuth(token));
  },

  submitRecommendationFeedback(
    viewerId: string,
    postId: string,
    type: 'not_interested' | 'hide' | 'more_like_this',
    reason?: RecommendationFeedbackReason,
    token?: string | null,
  ) {
    if (isMockBackend) return mockBackend.submitRecommendationFeedback(viewerId, postId, type, reason);
    return apiRequest<{ ok: boolean }>(
      `/api/v1/posts/${encodeURIComponent(postId)}/recommendation-feedback`,
      withAuth(token, { method: 'POST', body: reason ? { type, reason } : { type } }),
    );
  },

  undoRecommendationFeedback(viewerId: string, postId: string, token?: string | null) {
    if (isMockBackend) return mockBackend.undoRecommendationFeedback(viewerId, postId);
    return apiRequest<void>(
      `/api/v1/posts/${encodeURIComponent(postId)}/recommendation-feedback`,
      withAuth(token, { method: 'DELETE' }),
    );
  },

  getRecommendationReason(viewerId: string | null, postId: string, token?: string | null) {
    if (isMockBackend) return mockBackend.getRecommendationReason(viewerId, postId);
    return apiRequest<{ code: string; label: string }>(
      `/api/v1/posts/${encodeURIComponent(postId)}/recommendation-reason`,
      withAuth(token),
    );
  },

  getRecommendationPreferences(viewerId: string, token?: string | null) {
    if (isMockBackend) return mockBackend.getRecommendationPreferences(viewerId);
    return apiRequest<RecommendationPreferences>(
      '/api/v1/me/recommendation-preferences',
      withAuth(token),
    );
  },

  updateRecommendationPreferences(
    viewerId: string,
    patch: Partial<Omit<RecommendationPreferences, 'lastResetAt'>>,
    token?: string | null,
  ) {
    if (isMockBackend) return mockBackend.updateRecommendationPreferences(viewerId, patch);
    return apiRequest<RecommendationPreferences>(
      '/api/v1/me/recommendation-preferences',
      withAuth(token, { method: 'PATCH', body: patch }),
    );
  },

  setMuteWithScope(viewerId: string, targetUserId: string, scope: MuteScope, token?: string | null) {
    if (isMockBackend) return mockBackend.setMuteWithScope(viewerId, targetUserId, scope);
    return apiRequest<{ muted: boolean; scope: MuteScope }>(
      `/api/v1/users/${encodeURIComponent(targetUserId)}/mute`,
      withAuth(token, { method: 'PUT', body: { scope } }),
    );
  },

  unmuteUser(viewerId: string, targetUserId: string, token?: string | null) {
    if (isMockBackend) return mockBackend.unmuteUser(viewerId, targetUserId);
    return apiRequest<{ muted: boolean }>(
      `/api/v1/users/${encodeURIComponent(targetUserId)}/mute`,
      withAuth(token, { method: 'DELETE' }),
    );
  },

  setBlocked(viewerId: string, targetUserId: string, blocked: boolean, token?: string | null) {
    if (isMockBackend) return mockBackend.setBlocked(viewerId, targetUserId, blocked);
    return apiRequest<{ blocked: boolean }>(
      `/api/v1/users/${encodeURIComponent(targetUserId)}/block`,
      withAuth(token, { method: blocked ? 'PUT' : 'DELETE' }),
    );
  },

  authorizeDownload(viewerId: string | null, postId: string, token?: string | null) {
    if (isMockBackend) return mockBackend.authorizeDownload(viewerId, postId);
    return apiRequest<{ authorized: boolean; mediaUrl: string }>(
      `/api/v1/posts/${encodeURIComponent(postId)}/download-authorization`,
      withAuth(token, { method: 'POST' }),
    );
  },

  getMotionAudio(viewerId: string | null, postId: string, token?: string | null) {
    if (isMockBackend) return mockBackend.getMotionAudio(viewerId, postId);
    return apiRequest<AudioInfo>(
      `/api/v1/motion/${encodeURIComponent(postId)}/audio`,
      withAuth(token),
    );
  },

  setSavedAudio(viewerId: string, audioId: string, save: boolean, token?: string | null) {
    if (isMockBackend) return mockBackend.setSavedAudio(viewerId, audioId, save);
    return apiRequest<{ audioId: string; saved: boolean }>(
      `/api/v1/me/saved-audio/${encodeURIComponent(audioId)}`,
      withAuth(token, { method: save ? 'PUT' : 'DELETE' }),
    );
  },

  setCreativeReference(viewerId: string, postId: string, save: boolean, token?: string | null) {
    if (isMockBackend) return mockBackend.setCreativeReference(viewerId, postId, save);
    return apiRequest<{ postId: string; saved: boolean }>(
      `/api/v1/me/creative-references/${encodeURIComponent(postId)}`,
      withAuth(token, { method: save ? 'PUT' : 'DELETE' }),
    );
  },

  getPlaybackPreferences(viewerId: string, token?: string | null) {
    if (isMockBackend) return mockBackend.getPlaybackPreferences(viewerId);
    return apiRequest<PlaybackPreferences>(
      '/api/v1/me/playback-preferences',
      withAuth(token),
    );
  },

  updatePlaybackPreferences(
    viewerId: string,
    patch: Partial<PlaybackPreferences>,
    token?: string | null,
  ) {
    if (isMockBackend) return mockBackend.updatePlaybackPreferences(viewerId, patch);
    return apiRequest<PlaybackPreferences>(
      '/api/v1/me/playback-preferences',
      withAuth(token, { method: 'PATCH', body: patch }),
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
