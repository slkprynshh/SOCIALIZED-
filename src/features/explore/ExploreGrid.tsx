import { Film } from 'lucide-react';
import type { PostItem } from '@/contracts';

export function ExploreGrid({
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
        {posts.map((post, index) => {
          const media = post.media[0]!;
          const isLead = index === 0 && posts.length >= 4;
          return (
            <button
              key={post.id}
              type="button"
              onClick={() => onSelectPost(post)}
              aria-label={`Open post by @${post.author.username}: ${post.caption.slice(0, 48)}`}
              className={`group relative overflow-hidden rounded-[14px] bg-[var(--bg-secondary)] text-left ${
                isLead
                  ? 'col-span-2 aspect-[16/10] sm:col-span-2 sm:row-span-2 sm:aspect-auto'
                  : 'aspect-[4/5]'
              }`}
            >
              <img
                src={media.previewUrl}
                alt={media.altText || post.caption}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent p-2.5 text-white">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="truncate text-[12px] font-medium">
                    @{post.author.username}
                  </span>
                  {post.kind === 'motion' ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-medium text-[var(--accent-highlight)] backdrop-blur-sm">
                      <Film className="h-3 w-3" />
                      {media.durationSec ?? 25}s
                    </span>
                  ) : null}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
