import type { PostItem } from '@/contracts';
import { formatCompactCount, formatRelativeTime } from '@/lib/format';

function formatDuration(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = Math.floor(sec % 60);
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export function PostPreviewCard({ post }: { post: PostItem }) {
  const coverId = post.settingsSummary?.coverMediaId;
  const media = post.media.find((m) => m.id === coverId) ?? post.media[0]!;
  const isVideo = post.kind === 'motion' || media.kind === 'video';
  const title = post.caption.trim() || (isVideo ? 'Motion video' : 'Photo post');
  const isArchived = Boolean(post.settingsSummary?.archivedAt);
  const isPinned = Boolean(post.settingsSummary?.pinnedAt);

  const metaParts: string[] = [];
  if (typeof post.counters.views === 'number') {
    metaParts.push(`${formatCompactCount(post.counters.views)} views`);
  }
  metaParts.push(formatRelativeTime(post.createdAt));
  if (isArchived) metaParts.push('Archived');
  else if (isPinned) metaParts.push('Pinned');

  return (
    <div
      className="flex min-h-[78px] w-full items-center gap-3 rounded-[16px] border p-2"
      style={{
        backgroundColor: 'var(--studio-card)',
        borderColor: 'var(--studio-border)',
      }}
    >
      <div className="relative h-[64px] w-[104px] shrink-0 overflow-hidden rounded-[10px] bg-black/10">
        <img
          src={media.posterUrl ?? media.previewUrl}
          alt={media.altText || title}
          className="h-full w-full object-cover"
        />
        {isVideo && media.durationSec ? (
          <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-medium text-white tabular-nums">
            {formatDuration(media.durationSec)}
          </span>
        ) : null}
      </div>

      <div className="min-w-0 flex-1 pr-1">
        <p
          className="truncate text-[15px] font-semibold leading-snug"
          style={{ color: 'var(--studio-ink)' }}
        >
          {title}
        </p>
        <p
          className="mt-0.5 truncate text-[12px] leading-snug"
          style={{ color: 'var(--studio-ink-muted)' }}
        >
          {metaParts.join(' · ')}
        </p>
      </div>
    </div>
  );
}
