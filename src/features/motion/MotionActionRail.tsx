import { Bookmark, Heart, MessageCircle, MoreHorizontal, Share2 } from 'lucide-react';
import { formatCompactCount } from '@/lib/format';

export function MotionActionRail({
  liked,
  saved,
  likesCount,
  commentsCount,
  heartPulse,
  onLike,
  onComment,
  onShare,
  onSave,
  onMore,
}: {
  liked: boolean;
  saved: boolean;
  likesCount: number;
  commentsCount: number;
  heartPulse: boolean;
  onLike: () => void;
  onComment: () => void;
  onShare: () => void;
  onSave: () => void;
  onMore: () => void;
}) {
  const labelStyle = { textShadow: '0 1px 6px rgba(0,0,0,0.8)' };

  return (
    <div
      aria-label="Motion interactions"
      className="flex flex-col items-center gap-4 text-white"
    >
      <button
        type="button"
        aria-pressed={liked}
        aria-label={liked ? 'Unlike Motion clip' : 'Like Motion clip'}
        onClick={onLike}
        className="flex min-h-[48px] min-w-[48px] flex-col items-center justify-center gap-1 transition-transform active:scale-90"
      >
        <Heart
          className={`h-[26px] w-[26px] drop-shadow-md ${
            liked ? 'fill-[var(--status-like)] text-[var(--status-like)]' : 'text-white'
          } ${heartPulse ? 'animate-heart-pop' : ''}`}
        />
        <span className="text-[12px] font-medium" style={labelStyle}>
          {formatCompactCount(likesCount)}
        </span>
      </button>

      <button
        type="button"
        aria-label="Comments"
        onClick={onComment}
        className="flex min-h-[48px] min-w-[48px] flex-col items-center justify-center gap-1 transition-transform active:scale-90"
      >
        <MessageCircle className="h-[26px] w-[26px] drop-shadow-md" />
        <span className="text-[12px] font-medium" style={labelStyle}>
          {formatCompactCount(commentsCount)}
        </span>
      </button>

      <button
        type="button"
        aria-label="Share Motion clip"
        onClick={onShare}
        className="flex min-h-[48px] min-w-[48px] items-center justify-center transition-transform active:scale-90"
      >
        <Share2 className="h-[25px] w-[25px] drop-shadow-md" />
      </button>

      <button
        type="button"
        aria-pressed={saved}
        aria-label={saved ? 'Remove Motion clip from saved' : 'Save Motion clip'}
        onClick={onSave}
        className="flex min-h-[48px] min-w-[48px] items-center justify-center transition-transform active:scale-90"
      >
        <Bookmark
          className={`h-[25px] w-[25px] drop-shadow-md ${saved ? 'fill-white text-white' : ''}`}
        />
      </button>

      <button
        type="button"
        aria-label="More options"
        onClick={onMore}
        className="flex min-h-[44px] min-w-[44px] items-center justify-center transition-transform active:scale-90"
      >
        <MoreHorizontal className="h-[26px] w-[26px] drop-shadow-md" />
      </button>
    </div>
  );
}
