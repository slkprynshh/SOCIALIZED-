import { memo } from 'react';
import { Film } from 'lucide-react';
import type { PostItem } from '@/contracts';
import { buildLocalSrcSet, formatDuration } from '@/lib/format';
import { getPillarLabel, getPostPillar } from '@/features/home/pillars';

const ExploreTile = memo(function ExploreTile({
  post,
  index,
  isLead,
  onSelectPost,
}: {
  post: PostItem;
  index: number;
  isLead: boolean;
  onSelectPost: (post: PostItem) => void;
}) {
  const media = post.media[0]!;
  const pillar = getPostPillar(post);
  const pillarLabel = getPillarLabel(pillar);
  return (
    <button
      type="button"
      onClick={() => onSelectPost(post)}
      aria-label={`Open post by @${post.author.username}: ${post.caption.slice(0, 48)}`}
      className={`grid-tile-contain vertical-card-touch group relative overflow-hidden rounded-xl bg-[var(--bg-secondary)] text-left ${
        isLead
          ? 'col-span-2 aspect-[16/10] sm:col-span-2 sm:row-span-2 sm:aspect-auto'
          : 'aspect-[4/5]'
      }`}
    >
      <img
        src={media.previewUrl}
        srcSet={buildLocalSrcSet(media.previewUrl)}
        sizes={isLead ? '(max-width: 640px) 100vw, 440px' : '(max-width: 640px) 50vw, 220px'}
        alt={media.altText || post.caption}
        loading={index < 3 ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={index === 0 ? 'high' : 'auto'}
        className={`h-full w-full object-cover ${
          pillar === 'people' ? 'object-top' : 'object-center'
        } transition-transform duration-300 ease-out group-hover:scale-[1.03]`}
      />
      <span className="absolute left-2 top-2 rounded-full border border-white/15 bg-black/65 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
        {pillarLabel}
      </span>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent p-2.5 text-white">
        <div className="flex items-center justify-between gap-1.5">
          <span className="truncate text-[12px] font-medium">@{post.author.username}</span>
          {post.kind === 'motion' ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/15 bg-black/65 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--accent-highlight)] backdrop-blur-sm">
              <Film className="h-3 w-3" />
              {formatDuration(media.durationSec ?? 25)}
            </span>
          ) : null}
        </div>
      </div>
    </button>
  );
});

export const ExploreGrid = memo(function ExploreGrid({
  posts,
  onSelectPost,
}: {
  posts: PostItem[];
  onSelectPost: (post: PostItem) => void;
}) {
  return (
    <section aria-label="Posts">
      <h2 className="mb-3 text-[14px] font-semibold text-[var(--text-primary)]">
        Posts &amp; Motion
      </h2>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 sm:gap-2">
        {posts.map((post, index) => (
          <ExploreTile
            key={post.id}
            post={post}
            index={index}
            isLead={index === 0 && posts.length >= 4}
            onSelectPost={onSelectPost}
          />
        ))}
      </div>
    </section>
  );
});
