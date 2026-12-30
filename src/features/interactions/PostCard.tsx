import { Suspense, lazy, memo, useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Lock,
  MapPin,
  MoreHorizontal,
  ShieldAlert,
} from 'lucide-react';
import type { PostItem, StyliqPillar } from '@/contracts';
import { buildLocalSrcSet, formatDuration, formatRelativeTime, optimizeMediaUrl } from '@/lib/format';
import { getPostPillar } from '@/features/home/pillars';
import { projectXService } from '@/services/projectXService';
import { useAppStore } from '@/stores/appStore';
import { Avatar, Button } from '@/components/ui/Primitives';
import { CategoryMenuButton } from './CategoryMenuButton';
import { EngagementToolbar } from './EngagementToolbar';

const PostStudioSheet = lazy(() =>
  import('@/features/post-studio/components/PostStudioSheet').then((m) => ({
    default: m.PostStudioSheet,
  })),
);
const FeedControlsSheet = lazy(() =>
  import('@/features/feed-controls/components/FeedControlsSheet').then((m) => ({
    default: m.FeedControlsSheet,
  })),
);
const MediaViewer = lazy(() =>
  import('./MediaViewer').then((m) => ({ default: m.MediaViewer })),
);

export const PostCard = memo(function PostCard({
  post,
  priority = false,
  onMutatePost,
  onFilterCategory,
  onCategoryChanged,
  onPostDeleted,
  onPostUpdated,
}: {
  post: PostItem;
  priority?: boolean;
  onMutatePost?: () => void;
  onFilterCategory?: (pillar: StyliqPillar | null) => void;
  onCategoryChanged?: (nextPillar: StyliqPillar) => void;
  onPostDeleted?: (postId: string) => void;
  onPostUpdated?: (post: PostItem) => void;
}) {
  const activeUserId = useAppStore((s) => s.activeUserId);
  const pushToast = useAppStore((s) => s.pushToast);
  const queryClient = useQueryClient();

  const [slideIndex, setSlideIndex] = useState(0);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [controlsOpen, setControlsOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [warningDismissed, setWarningDismissed] = useState(false);
  const [mediaLoaded, setMediaLoaded] = useState(false);
  const [mediaError, setMediaError] = useState(false);
  const [heartPulse, setHeartPulse] = useState(false);

  const [optimisticLiked, setOptimisticLiked] = useState<boolean | null>(null);
  const [optimisticSaved, setOptimisticSaved] = useState<boolean | null>(null);

  const liked = optimisticLiked ?? post.viewerState.liked;
  const saved = optimisticSaved ?? post.viewerState.saved;
  const likeCount =
    post.counters.likes +
    (optimisticLiked === null
      ? 0
      : optimisticLiked === post.viewerState.liked
        ? 0
        : optimisticLiked
          ? 1
          : -1);

  const commentsQuery = useQuery({
    queryKey: ['comments', post.id],
    queryFn: ({ signal }) => projectXService.getComments(post.id, signal),
    enabled: commentsOpen,
  });

  // Preload adjacent carousel frames only on user intent (hover/pointerDown/focus)
  const preloadAdjacentSlides = useCallback(() => {
    if (post.media.length <= 1 || typeof Image === 'undefined') return;
    const neighbors = [post.media[slideIndex - 1], post.media[slideIndex + 1]].filter(Boolean);
    for (const item of neighbors) {
      if (!item?.previewUrl) continue;
      const img = new Image();
      img.decoding = 'async';
      img.src = optimizeMediaUrl(item.previewUrl);
    }
  }, [post.media, slideIndex]);

  const handleLike = useCallback(async () => {
    const nextLiked = !liked;
    setOptimisticLiked(nextLiked);
    if (nextLiked) {
      setHeartPulse(true);
      window.setTimeout(() => setHeartPulse(false), 220);
    }
    try {
      await projectXService.toggleLike(post.id);
      setOptimisticLiked(null);
      await queryClient.invalidateQueries({ queryKey: ['feed'] });
      onMutatePost?.();
    } catch {
      setOptimisticLiked(null);
      pushToast('error', 'Could not update like. Reverted.');
    }
  }, [liked, onMutatePost, post.id, pushToast, queryClient]);

  const handleSave = useCallback(async () => {
    const nextSaved = !saved;
    setOptimisticSaved(nextSaved);
    try {
      await projectXService.toggleSave(post.id);
      setOptimisticSaved(null);
      pushToast('info', nextSaved ? 'Saved to your private collection' : 'Removed from saved');
      await queryClient.invalidateQueries({ queryKey: ['feed'] });
      await queryClient.invalidateQueries({ queryKey: ['profile'] });
      onMutatePost?.();
    } catch {
      setOptimisticSaved(null);
      pushToast('error', 'Could not update save state.');
    }
  }, [onMutatePost, post.id, pushToast, queryClient, saved]);

  const handleShare = useCallback(async () => {
    try {
      const shareUrl = `${window.location.origin}/u/${post.author.username}#${post.id}`;
      if (navigator.share) {
        await navigator.share({ title: `${post.author.displayName} on styliq.`, url: shareUrl });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
      }
      await projectXService.incrementShare(post.id);
      pushToast('success', 'Post link copied');
      await queryClient.invalidateQueries({ queryKey: ['feed'] });
    } catch {
      // Share sheet cancelled
    }
  }, [post.author.displayName, post.author.username, post.id, pushToast, queryClient]);

  const handleToggleComments = useCallback(() => {
    setCommentsOpen((o) => !o);
  }, []);

  if (!post.viewerState.canView || post.viewerState.unavailableReason) {
    return (
      <div className="feed-card-contain rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 text-sm text-[var(--text-secondary)]">
        <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
          <ShieldAlert className="h-4 w-4 text-[var(--text-muted)]" />
          <span>Post unavailable</span>
        </div>
        <p className="mt-1 text-xs">
          This post is private, restricted, or removed by its creator.
        </p>
      </div>
    );
  }

  const activeMedia = post.media[slideIndex] ?? post.media[0]!;
  const isLongCaption = post.caption.length > 110;
  const isOwner = activeUserId === post.author.id;
  const isPortraitPillar = getPostPillar(post) === 'people';

  async function handleAddComment(e: React.FormEvent) {
    e.preventDefault();
    if (!activeUserId || !commentText.trim()) return;
    try {
      await projectXService.addComment(activeUserId, post.id, commentText);
      setCommentText('');
      await queryClient.invalidateQueries({ queryKey: ['comments', post.id] });
      await queryClient.invalidateQueries({ queryKey: ['feed'] });
    } catch {
      pushToast('error', 'Failed to post comment');
    }
  }

  function changeSlide(nextIndex: number) {
    if (nextIndex === slideIndex) return;
    setMediaLoaded(false);
    setMediaError(false);
    setSlideIndex(nextIndex);
  }

  return (
    <article
      aria-label={`Post by ${post.author.displayName}`}
      className={`${
        priority ? '' : 'feed-card-contain '
      }vertical-card-touch rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:border-[var(--accent-border-hover)]`}
    >
      {/* Clean Creator Header */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <Link
          to={`/u/${post.author.username}`}
          className="flex min-w-0 items-center gap-2.5"
        >
          <Avatar src={post.author.avatarUrl} name={post.author.displayName} size="sm" />
          <div className="min-w-0 leading-tight">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
                @{post.author.username}
              </span>
              {post.visibility !== 'public' ? (
                <span title="Followers-only or private" aria-label="Followers-only">
                  <Lock className="h-3 w-3 text-[var(--text-muted)]" />
                </span>
              ) : null}
              <span className="text-[12px] text-[var(--text-muted)]">·</span>
              <time
                dateTime={post.createdAt}
                className="text-[12px] text-[var(--text-muted)]"
              >
                {formatRelativeTime(post.createdAt)}
              </time>
            </div>
            {post.locationLabel ? (
              <div className="mt-0.5 flex items-center gap-1 truncate text-[12px] text-[var(--text-muted)]">
                <MapPin aria-hidden="true" className="h-3 w-3 shrink-0" />
                <span className="truncate">{post.locationLabel}</span>
              </div>
            ) : null}
          </div>
        </Link>

        <div className="flex shrink-0 items-center gap-1">
          <CategoryMenuButton
            post={post}
            isOwner={isOwner}
            onFilterCategory={onFilterCategory}
            onCategoryChanged={onCategoryChanged}
          />
          <button
            type="button"
            aria-label={isOwner ? 'Open Post studio' : 'Post options'}
            onClick={() => {
              if (isOwner) {
                setStudioOpen(true);
              } else {
                setControlsOpen(true);
              }
            }}
            className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <MoreHorizontal className="h-[18px] w-[18px]" />
          </button>
        </div>
      </div>

      {/* Rounded Media Container with Shimmer Loading & Dark Glass Carousel Controls */}
      <div
        onMouseEnter={preloadAdjacentSlides}
        onPointerDown={preloadAdjacentSlides}
        onFocus={preloadAdjacentSlides}
        className="relative w-full overflow-hidden rounded-xl bg-[var(--shimmer-base)]"
        style={{ aspectRatio: String(activeMedia.aspectRatio || 0.8) }}
      >
        {!priority && !mediaLoaded && !mediaError && !(post.contentWarning && !warningDismissed) ? (
          <div aria-hidden="true" className="shimmer-bg absolute inset-0" />
        ) : null}

        {post.contentWarning && !warningDismissed ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[var(--bg-subtle)] p-6 text-center">
            <AlertTriangle className="h-6 w-6 text-[var(--status-warning)]" />
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">Content notice</p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">{post.contentWarning}</p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => setWarningDismissed(true)}>
              Reveal media
            </Button>
          </div>
        ) : mediaError ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[var(--bg-subtle)] p-6 text-center text-xs text-[var(--text-secondary)]">
            <p>Media could not be loaded.</p>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setMediaError(false);
                setMediaLoaded(false);
              }}
            >
              Retry media
            </Button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setViewerOpen(true)}
            aria-label={`Open full view for photo by ${post.author.displayName}`}
            className="block h-full w-full cursor-zoom-in p-0"
          >
            <img
              src={optimizeMediaUrl(activeMedia.previewUrl)}
              srcSet={buildLocalSrcSet(activeMedia.previewUrl)}
              sizes="(max-width: 640px) calc(100vw - 32px), 648px"
              alt={activeMedia.altText || post.caption}
              width={activeMedia.width || 900}
              height={activeMedia.height || 1200}
              onLoad={() => setMediaLoaded(true)}
              onError={() => {
                setMediaError(true);
                setMediaLoaded(true);
              }}
              className={`h-full w-full object-cover ${isPortraitPillar ? 'object-top' : 'object-center'} ${
                priority
                  ? 'opacity-100'
                  : `transition-opacity duration-200 ${mediaLoaded ? 'opacity-100' : 'opacity-0'}`
              }`}
              loading={priority ? 'eager' : 'lazy'}
              decoding={priority ? 'sync' : 'async'}
              fetchPriority={priority ? 'high' : 'auto'}
            />
          </button>
        )}

        {post.kind === 'motion' ? (
          <Link
            to="/motion"
            className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/65 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-white backdrop-blur-sm transition hover:bg-black/80"
          >
            <span>Motion · {formatDuration(activeMedia.durationSec ?? 25)}</span>
          </Link>
        ) : null}

        {post.media.length > 1 ? (
          <>
            <div className="absolute right-3 top-3 rounded-full border border-white/15 bg-black/65 px-2.5 py-1 text-[11px] font-semibold tabular-nums tracking-wide text-white backdrop-blur-sm">
              {slideIndex + 1}/{post.media.length}
            </div>
            {slideIndex > 0 ? (
              <button
                type="button"
                aria-label="Previous image"
                onClick={() => changeSlide(Math.max(0, slideIndex - 1))}
                className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/65 text-white backdrop-blur-sm transition-transform hover:bg-black/80 active:scale-95"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            ) : null}
            {slideIndex < post.media.length - 1 ? (
              <button
                type="button"
                aria-label="Next image"
                onClick={() => changeSlide(Math.min(post.media.length - 1, slideIndex + 1))}
                className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/65 text-white backdrop-blur-sm transition-transform hover:bg-black/80 active:scale-95"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            ) : null}
          </>
        ) : null}
      </div>

      {/* Action Bar + Caption */}
      <div className="mt-2 space-y-1.5">
        <EngagementToolbar
          liked={liked}
          saved={saved}
          likesCount={likeCount}
          commentsCount={post.counters.comments}
          commentsOpen={commentsOpen}
          heartPulse={heartPulse}
          hideLikeCount={!isOwner && post.settingsSummary?.showLikeCount === false}
          onLike={handleLike}
          onComment={handleToggleComments}
          onShare={handleShare}
          onSave={handleSave}
        />

        <p className="px-1 text-[14px] leading-[1.55] text-[var(--text-primary)]">
          <span className="mr-1.5 font-semibold">{post.author.username}</span>
          <span className="text-[var(--text-secondary)]">
            {isLongCaption && !captionExpanded
              ? `${post.caption.slice(0, 110)}...`
              : post.caption}
          </span>
          {isLongCaption ? (
            <button
              type="button"
              onClick={() => setCaptionExpanded((v) => !v)}
              className="ml-1 text-[13px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              {captionExpanded ? 'less' : 'more'}
            </button>
          ) : null}
        </p>

        {/* Comments Drawer */}
        {commentsOpen ? (
          <div className="mx-1 mt-2 space-y-3 border-t border-[var(--border-subtle)] pt-3">
            {commentsQuery.isLoading ? (
              <p className="text-xs text-[var(--text-muted)]">Loading comments...</p>
            ) : (commentsQuery.data?.length ?? 0) === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                No comments yet. Start a thoughtful conversation.
              </p>
            ) : (
              <ul className="space-y-2">
                {commentsQuery.data?.map((cmt) => (
                  <li key={cmt.id} className="text-xs leading-relaxed">
                    <span className="font-semibold text-[var(--text-primary)]">
                      @{cmt.author.username}
                    </span>{' '}
                    <span className="text-[var(--text-secondary)]">{cmt.body}</span>
                  </li>
                ))}
              </ul>
            )}

            {post.settingsSummary?.commentsEnabled === false ? (
              <p className="text-xs text-[var(--text-muted)]">
                Comments are turned off for this post.
              </p>
            ) : activeUserId ? (
              <form onSubmit={handleAddComment} className="flex gap-2">
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Write a comment..."
                  aria-label="Write a comment"
                  className="min-h-[40px] flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-xs text-[var(--text-primary)]"
                />
                <Button type="submit" size="sm" disabled={!commentText.trim()}>
                  Post
                </Button>
              </form>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Immersive Media Viewer */}
      {viewerOpen ? (
        <Suspense fallback={null}>
          <MediaViewer
            open={viewerOpen}
            media={post.media}
            initialIndex={slideIndex}
            authorUsername={post.author.username}
            onClose={() => setViewerOpen(false)}
          />
        </Suspense>
      ) : null}

      {/* Post Studio (Owner-only) vs Feed Controls (Viewer) */}
      {isOwner && studioOpen ? (
        <Suspense fallback={null}>
          <PostStudioSheet
            open={studioOpen}
            post={post}
            onClose={() => setStudioOpen(false)}
            onPostUpdated={onPostUpdated}
            onPostDeleted={onPostDeleted}
          />
        </Suspense>
      ) : null}
      {!isOwner && controlsOpen ? (
        <Suspense fallback={null}>
          <FeedControlsSheet
            open={controlsOpen}
            post={post}
            onClose={() => setControlsOpen(false)}
            onPostSavedChange={(nextSaved) => setOptimisticSaved(nextSaved)}
          />
        </Suspense>
      ) : null}
    </article>
  );
});
