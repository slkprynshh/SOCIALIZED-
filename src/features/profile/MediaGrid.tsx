import { Film, Layers, Pin } from 'lucide-react';
import type { PostItem } from '@/contracts';
import { getPillarLabel, getPostPillar } from '@/features/home/pillars';

export function MediaGrid({
  posts,
  onSelectPost,
}: {
  posts: PostItem[];
  onSelectPost: (post: PostItem) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
      {posts.map((post) => {
        const coverId = post.settingsSummary?.coverMediaId;
        const media = post.media.find((m) => m.id === coverId) ?? post.media[0]!;
        const isPinned = Boolean(post.settingsSummary?.pinnedAt);
        const pillarLabel = getPillarLabel(getPostPillar(post));
        return (
          <button
            key={post.id}
            type="button"
            onClick={() => onSelectPost(post)}
            aria-label={`Open ${pillarLabel} post by ${post.author.displayName}: ${post.caption.slice(0, 48)}`}
            className="group relative aspect-[4/5] overflow-hidden rounded-xl bg-[var(--shimmer-base)]"
          >
            <img
              src={media.previewUrl}
              alt={media.altText || post.caption}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.03]"
            />
            {isPinned ? (
              <span
                aria-label="Pinned post"
                className="absolute left-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-md"
              >
                <Pin className="h-3.5 w-3.5" />
              </span>
            ) : null}
            {post.kind === 'motion' ? (
              <span
                aria-hidden="true"
                className="absolute right-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-md"
              >
                <Film className="h-3.5 w-3.5" />
              </span>
            ) : post.media.length > 1 ? (
              <span
                aria-hidden="true"
                className="absolute right-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-md"
              >
                <Layers className="h-3.5 w-3.5" />
              </span>
            ) : null}

            <span className="absolute bottom-1.5 left-1.5 rounded-full border border-white/15 bg-black/55 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-md">
              {pillarLabel}
            </span>
          </button>
        );
      })}
    </div>
  );
}
