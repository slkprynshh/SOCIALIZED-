import { memo } from 'react';
import { Bookmark, Heart, MessageCircle, Send } from 'lucide-react';
import { formatCompactCount } from '@/lib/format';

export const EngagementToolbar = memo(function EngagementToolbar({
  liked,
  saved,
  likesCount,
  commentsCount,
  commentsOpen,
  heartPulse,
  hideLikeCount = false,
  onLike,
  onComment,
  onShare,
  onSave,
}: {
  liked: boolean;
  saved: boolean;
  likesCount: number;
  commentsCount: number;
  commentsOpen: boolean;
  heartPulse: boolean;
  hideLikeCount?: boolean;
  onLike: () => void;
  onComment: () => void;
  onShare: () => void;
  onSave: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      {/* Left Engagement Cluster: Like & Comment */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-pressed={liked}
          aria-label={liked ? 'Unlike post' : 'Like post'}
          onClick={onLike}
          className={`inline-flex min-h-[44px] items-center gap-1.5 px-2 text-[13px] font-medium transition-transform duration-150 active:scale-95 ${
            liked
              ? 'text-[var(--status-like)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Heart
            className={`h-[21px] w-[21px] stroke-[1.65] ${liked ? 'fill-current' : ''} ${
              heartPulse ? 'animate-heart-pop' : ''
            }`}
          />
          {!hideLikeCount ? (
            <span className="tabular-nums">{formatCompactCount(Math.max(0, likesCount))}</span>
          ) : null}
        </button>

        <button
          type="button"
          aria-expanded={commentsOpen}
          aria-label="Toggle comments"
          onClick={onComment}
          className="inline-flex min-h-[44px] items-center gap-1.5 px-2 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] active:scale-95"
        >
          <MessageCircle className="h-[21px] w-[21px] stroke-[1.65]" />
          <span className="tabular-nums">{formatCompactCount(commentsCount)}</span>
        </button>
      </div>

      {/* Right Utility Cluster: Share & Save */}
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          aria-label="Share post"
          onClick={onShare}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] active:scale-95"
        >
          <Send className="h-[19px] w-[19px] stroke-[1.65]" />
        </button>

        <button
          type="button"
          aria-pressed={saved}
          aria-label={saved ? 'Remove from saved' : 'Save post'}
          onClick={onSave}
          className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center transition-colors active:scale-95 ${
            saved
              ? 'text-[var(--accent-primary)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Bookmark className={`h-[21px] w-[21px] stroke-[1.65] ${saved ? 'fill-current' : ''}`} />
        </button>
      </div>
    </div>
  );
});
