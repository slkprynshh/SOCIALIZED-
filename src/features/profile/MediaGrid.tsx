import { memo } from 'react';
import { Film, Layers, Pin } from 'lucide-react';
import type { PostItem } from '@/contracts';
import { buildLocalSrcSet, formatDuration } from '@/lib/format';
import { getPillarLabel, getPostPillar } from '@/features/home/pillars';

const MediaGridTile = memo(function MediaGridTile({
  post,
  index,
  onSelectPost,
}: {
  post: PostItem;
  index: number;
  onSelectPost: (post: PostItem) => void;
}) {
  const coverId = post.settingsSummary?.coverMediaId;
  const media = post.media.find((m) => m.id === coverId) ?? post.media[0]!;
  const isPinned = Boolean(post.settingsSummary?.pinnedAt);
  const pillar = getPostPillar(post);
  const pillarLabel = getPillarLabel(pillar);
  return (
    <button
      type="button"
      onClick={() => onSelectPost(post)}
      aria-label={`Open ${pillarLabel} post by ${post.author.displayName}: ${post.caption.slice(0, 48)}`}
      className="grid-tile-contain vertical-card-touch group relative aspect-[4/5] overflow-hidden rounded-xl bg-[var(--shimmer-base)]"
    >
      <img
        src={media.previewUrl}
        srcSet={buildLocalSrcSet(media.previewUrl)}
        sizes="(max-width: 640px) 33vw, 220px"
        alt={media.altText || post.caption}
        loading={index < 6 ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={index < 3 ? 'high' : 'auto'}
        className={`h-full w-full object-cover ${
          pillar === 'people' ? 'object-top' : 'object-center'
        } transition-transform duration-200 ease-out group-hover:scale-[1.03]`}
      />
      {isPinned ? (
        <span
          aria-label="Pinned post"
          className="absolute left-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full border border-white/15 bg-black/65 text-white backdrop-blur-sm"
        >
          <Pin className="h-3.5 w-3.5" />
        </span>
      ) : null}
      {post.kind === 'motion' ? (
        <span
          aria-label={`Motion duration ${formatDuration(media.durationSec ?? 25)}`}
          className="absolute right-1.5 top-1.5 inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white backdrop-blur-sm"
        >
          <Film className="h-3 w-3" />
          {formatDuration(media.durationSec ?? 25)}
        </span>
      ) : post.media.length > 1 ? (
        <span
          aria-label={`Carousel of ${post.media.length} items`}
          className="absolute right-1.5 top-1.5 inline-flex h-6 items-center gap-1 rounded-full border border-white/15 bg-black/65 px-2 text-[10px] font-semibold tabular-nums text-white backdrop-blur-sm"
        >
          <Layers className="h-3 w-3" />
          {post.media.length}
        </span>
      ) : null}

      <span className="absolute bottom-1.5 left-1.5 rounded-full border border-white/15 bg-black/65 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
        {pillarLabel}
      </span>
    </button>
  );
});

export const MediaGrid = memo(function MediaGrid({
  posts,
  onSelectPost,
}: {
  posts: PostItem[];
  onSelectPost: (post: PostItem) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
      {posts.map((post, index) => (
        <MediaGridTile
          key={post.id}
          post={post}
          index={index}
          onSelectPost={onSelectPost}
        />
      ))}
    </div>
  );
});
