import { Film, Layers } from 'lucide-react';
import type { PostItem } from '@/contracts';

export function MediaGrid({
  posts,
  onSelectPost,
}: {
  posts: PostItem[];
  onSelectPost: (post: PostItem) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-1 sm:gap-1.5">
      {posts.map((post) => {
        const media = post.media[0]!;
        return (
          <button
            key={post.id}
            type="button"
            onClick={() => onSelectPost(post)}
            aria-label={`Open post by ${post.author.displayName}: ${post.caption.slice(0, 48)}`}
            className="group relative aspect-[4/5] overflow-hidden rounded-[8px] bg-[var(--bg-secondary)] sm:rounded-[12px]"
          >
            <img
              src={media.previewUrl}
              alt={media.altText || post.caption}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.03]"
            />
            {post.kind === 'motion' ? (
              <span
                aria-hidden="true"
                className="absolute right-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-sm"
              >
                <Film className="h-3.5 w-3.5" />
              </span>
            ) : post.media.length > 1 ? (
              <span
                aria-hidden="true"
                className="absolute right-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-sm"
              >
                <Layers className="h-3.5 w-3.5" />
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
