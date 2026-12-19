import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Flag,
  Lock,
  MoreHorizontal,
  ShieldAlert,
  VolumeX,
} from 'lucide-react';
import type { PostItem } from '@/contracts';
import { formatRelativeTime } from '@/lib/format';
import { projectXService } from '@/services/projectXService';
import { useAppStore } from '@/stores/appStore';
import { Avatar, Button } from '@/components/ui/Primitives';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { ReportModal } from '@/features/safety/ReportModal';
import { EngagementToolbar } from './EngagementToolbar';
import { MediaViewer } from './MediaViewer';

export function PostCard({
  post,
  onMutatePost,
}: {
  post: PostItem;
  onMutatePost?: () => void;
}) {
  const activeUserId = useAppStore((s) => s.activeUserId);
  const pushToast = useAppStore((s) => s.pushToast);
  const queryClient = useQueryClient();

  const [slideIndex, setSlideIndex] = useState(0);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [warningDismissed, setWarningDismissed] = useState(false);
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

  if (!post.viewerState.canView || post.viewerState.unavailableReason) {
    return (
      <div className="border-b border-[var(--border-subtle)] px-4 py-6 text-sm text-[var(--text-secondary)]">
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

  async function handleLike() {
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
  }

  async function handleSave() {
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
  }

  async function handleShare() {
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
  }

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

  async function handleHide() {
    setMenuOpen(false);
    await projectXService.hidePost(post.id);
    pushToast('info', 'Post hidden from your feed');
    await queryClient.invalidateQueries({ queryKey: ['feed'] });
  }

  async function handleMuteAuthor() {
    if (!activeUserId) return;
    setMenuOpen(false);
    await projectXService.toggleMute(activeUserId, post.author.id);
    pushToast('info', `Muted @${post.author.username}`);
    await queryClient.invalidateQueries({ queryKey: ['feed'] });
  }

  return (
    <article
      aria-label={`Post by ${post.author.displayName}`}
      className="border-b border-[var(--border-subtle)] pb-4 pt-2"
    >
      {/* Compact Creator Header */}
      <div className="flex items-center justify-between gap-2 px-3 pb-2.5 sm:px-0">
        <Link
          to={`/u/${post.author.username}`}
          className="flex min-w-0 items-center gap-2.5"
        >
          <Avatar src={post.author.avatarUrl} name={post.author.displayName} size="sm" />
          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
                {post.author.username}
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
              <div className="truncate text-[12px] text-[var(--text-muted)]">
                {post.locationLabel}
              </div>
            ) : null}
          </div>
        </Link>

        <button
          type="button"
          aria-label="Post options"
          onClick={() => setMenuOpen(true)}
          className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
        >
          <MoreHorizontal className="h-[19px] w-[19px]" />
        </button>
      </div>

      {/* Minimal-Margin Immersive Media (12px rounded, natural proportions) */}
      <div className="px-2 sm:px-0">
        <div
          className="relative w-full overflow-hidden rounded-[12px] bg-[var(--bg-secondary)]"
          style={{ aspectRatio: String(activeMedia.aspectRatio || 0.8) }}
        >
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
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center text-xs text-[var(--text-secondary)]">
              <p>Media could not be loaded.</p>
              <Button size="sm" variant="secondary" onClick={() => setMediaError(false)}>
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
                src={activeMedia.previewUrl}
                alt={activeMedia.altText || post.caption}
                onError={() => setMediaError(true)}
                className="h-full w-full object-cover"
                loading="lazy"
              />
            </button>
          )}

          {post.kind === 'motion' ? (
            <Link
              to="/motion"
              className="absolute left-2.5 top-2.5 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-medium text-[#F7F4ED]"
            >
              Motion · {activeMedia.durationSec ?? 25}s
            </Link>
          ) : null}

          {post.media.length > 1 ? (
            <>
              <div className="absolute right-2.5 top-2.5 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-medium text-white">
                {slideIndex + 1} / {post.media.length}
              </div>
              {slideIndex > 0 ? (
                <button
                  type="button"
                  aria-label="Previous image"
                  onClick={() => setSlideIndex((i) => Math.max(0, i - 1))}
                  className="absolute left-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              ) : null}
              {slideIndex < post.media.length - 1 ? (
                <button
                  type="button"
                  aria-label="Next image"
                  onClick={() => setSlideIndex((i) => Math.min(post.media.length - 1, i + 1))}
                  className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              ) : null}
            </>
          ) : null}
        </div>
      </div>

      {/* Outlined Engagement Toolbar + Compact Caption */}
      <div className="space-y-1 px-2 pt-1 sm:px-0">
        <EngagementToolbar
          liked={liked}
          saved={saved}
          likesCount={likeCount}
          commentsCount={post.counters.comments}
          commentsOpen={commentsOpen}
          heartPulse={heartPulse}
          onLike={handleLike}
          onComment={() => setCommentsOpen((o) => !o)}
          onShare={handleShare}
          onSave={handleSave}
        />

        <p className="px-2 text-[14px] leading-[1.45] text-[var(--text-primary)]">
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
          <div className="mx-2 mt-2 space-y-3 border-t border-[var(--border-subtle)] pt-3">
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

            {activeUserId ? (
              <form onSubmit={handleAddComment} className="flex gap-2">
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Write a comment..."
                  aria-label="Write a comment"
                  className="min-h-[40px] flex-1 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-secondary)] px-3 text-xs text-[var(--text-primary)]"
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
      <MediaViewer
        open={viewerOpen}
        media={post.media}
        initialIndex={slideIndex}
        authorUsername={post.author.username}
        onClose={() => setViewerOpen(false)}
      />

      {/* Contextual Action Sheet */}
      <BottomSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title={`@${post.author.username}`}
      >
        <div className="space-y-1">
          <button
            type="button"
            onClick={handleHide}
            className="flex min-h-[46px] w-full items-center gap-3 rounded-[12px] px-3 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <EyeOff className="h-[18px] w-[18px] text-[var(--text-secondary)]" />
            Hide this post
          </button>
          {activeUserId !== post.author.id ? (
            <button
              type="button"
              onClick={handleMuteAuthor}
              className="flex min-h-[46px] w-full items-center gap-3 rounded-[12px] px-3 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            >
              <VolumeX className="h-[18px] w-[18px] text-[var(--text-secondary)]" />
              Mute @{post.author.username}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setReportOpen(true);
            }}
            className="flex min-h-[46px] w-full items-center gap-3 rounded-[12px] px-3 text-sm font-medium text-[var(--status-error)] hover:bg-[var(--status-error-bg)]"
          >
            <Flag className="h-[18px] w-[18px]" />
            Report post
          </button>
        </div>
      </BottomSheet>

      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        targetType="post"
        targetId={post.id}
        targetLabel={`@${post.author.username}'s post`}
      />
    </article>
  );
}
