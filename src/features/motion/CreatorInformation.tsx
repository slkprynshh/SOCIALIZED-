import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Music2 } from 'lucide-react';
import type { PostItem } from '@/contracts';
import { formatDuration, formatRelativeTime } from '@/lib/format';
import { getPillarLabel, getPostPillar } from '@/features/home/pillars';
import { Avatar } from '@/components/ui/Primitives';

export function CreatorInformation({
  clip,
  isOwnClip,
  isFollowing,
  onToggleFollow,
  captionsText,
  showCaptions,
}: {
  clip: PostItem;
  isOwnClip: boolean;
  isFollowing: boolean;
  onToggleFollow: () => void;
  captionsText?: string;
  showCaptions: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const isLong = clip.caption.length > 78;
  const pillarLabel = getPillarLabel(getPostPillar(clip));
  const durationLabel = formatDuration(clip.media[0]?.durationSec ?? 25);

  return (
    <div className="min-w-0 flex-1 space-y-2 text-white">
      {showCaptions && captionsText ? (
        <div
          aria-label="Video captions"
          className="inline-block max-w-full rounded-[10px] bg-black/75 px-2.5 py-1.5 text-[12px] leading-snug text-white"
        >
          {captionsText}
        </div>
      ) : null}

      {/* Explicit Category & Duration Metadata Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="rounded-full border border-white/20 bg-black/65 px-2.5 py-0.5 text-[10px] font-semibold tracking-wide text-white backdrop-blur-sm">
          {pillarLabel}
        </span>
        <span className="rounded-full border border-white/20 bg-black/65 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-white/95 backdrop-blur-sm">
          {durationLabel}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <Link to={`/u/${clip.author.username}`} className="flex items-center gap-2.5">
          <Avatar src={clip.author.avatarUrl} name={clip.author.displayName} size="md" />
          <div className="leading-tight">
            <div className="text-[15px] font-semibold drop-shadow-sm">
              {clip.author.displayName}
            </div>
            <time dateTime={clip.createdAt} className="text-[12px] text-white/80">
              @{clip.author.username} · {formatRelativeTime(clip.createdAt)}
            </time>
          </div>
        </Link>

        {!isOwnClip ? (
          <button
            type="button"
            aria-pressed={isFollowing}
            onClick={onToggleFollow}
            className={`min-h-[32px] rounded-full border px-3.5 text-[12px] font-medium transition-colors ${
              isFollowing
                ? 'border-white/40 bg-white/15 text-white'
                : 'border-white/85 bg-black/35 text-white hover:bg-white/20'
            }`}
          >
            {isFollowing ? 'Following' : 'Follow'}
          </button>
        ) : null}
      </div>

      <p className="text-[13px] leading-snug text-white/95 drop-shadow-sm">
        {isLong && !expanded ? `${clip.caption.slice(0, 78)}...` : clip.caption}
        {isLong ? (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="ml-1 font-semibold text-white"
          >
            {expanded ? 'less' : 'more'}
          </button>
        ) : null}
      </p>

      <div className="inline-flex max-w-full items-center gap-1.5 text-[12px] text-white/85">
        <Music2 className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">Original audio · @{clip.author.username}</span>
      </div>
    </div>
  );
}
