import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Clock, Hash, Trash2 } from 'lucide-react';
import type { InterestCategory, PostItem } from '@/contracts';
import { formatCompactCount } from '@/lib/format';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { projectXService } from '@/services/projectXService';
import { useAppStore } from '@/stores/appStore';
import { Avatar } from '@/components/ui/Primitives';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, ErrorState } from '@/components/feedback/FeedbackStates';
import { PostCard } from '@/features/interactions/PostCard';
import { SearchHeader } from './SearchHeader';
import { ExploreGrid } from './ExploreGrid';

export function ExplorePage() {
  const activeUserId = useAppStore((s) => s.activeUserId);
  const recentSearches = useAppStore((s) => s.recentSearches);
  const addRecentSearch = useAppStore((s) => s.addRecentSearch);
  const clearRecentSearches = useAppStore((s) => s.clearRecentSearches);

  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<InterestCategory | 'all'>('all');
  const [filter, setFilter] = useState<'all' | 'posts' | 'creators' | 'motion'>('all');
  const [selectedPost, setSelectedPost] = useState<PostItem | null>(null);

  const debouncedQuery = useDebouncedValue(query, 240);

  const exploreQuery = useQuery({
    queryKey: ['explore', activeUserId, debouncedQuery, selectedCategory, filter],
    queryFn: ({ signal }) =>
      projectXService.searchExplore(
        {
          viewerId: activeUserId,
          query: debouncedQuery,
          category: selectedCategory,
          filter,
        },
        signal,
      ),
  });

  function handleSelectSuggestion(term: string) {
    setQuery(term);
    addRecentSearch(term);
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (query.trim()) addRecentSearch(query);
  }

  return (
    <div className="space-y-5">
      <SearchHeader
        query={query}
        onQueryChange={setQuery}
        onSubmit={handleSearchSubmit}
        selectedCategory={selectedCategory}
        onSelectCategory={setSelectedCategory}
        filter={filter}
        onSelectFilter={setFilter}
      />

      {/* Recent Searches */}
      {!query && recentSearches.length > 0 ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[12px] text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Clock className="h-3.5 w-3.5" /> Recent searches
            </span>
            <button
              type="button"
              onClick={clearRecentSearches}
              className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
            >
              <Trash2 className="h-3.5 w-3.5" /> Clear
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {recentSearches.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => handleSelectSuggestion(term)}
                className="min-h-[32px] rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-[12px] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              >
                {term}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {exploreQuery.isLoading ? (
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 sm:gap-2">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="aspect-[4/5] animate-pulse rounded-[14px] bg-[var(--bg-card)]"
            />
          ))}
        </div>
      ) : exploreQuery.isError ? (
        <ErrorState
          title="Search failed"
          message="Could not load Explore results."
          onRetry={() => exploreQuery.refetch()}
        />
      ) : (
        <div className="space-y-6">
          {/* Trending Hashtags */}
          {(exploreQuery.data?.hashtags.length ?? 0) > 0 ? (
            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
              {exploreQuery.data?.hashtags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => handleSelectSuggestion(tag)}
                  className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-full bg-[var(--bg-subtle)] px-3 text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <Hash className="h-3 w-3 text-[var(--accent-primary)]" />
                  {tag}
                </button>
              ))}
            </div>
          ) : null}

          {/* Creator Discovery */}
          {(exploreQuery.data?.creators.length ?? 0) > 0 ? (
            <section aria-label="Creators">
              <h2 className="mb-2.5 text-[14px] font-semibold text-[var(--text-primary)]">
                Creators
              </h2>
              <div className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-card)]">
                {exploreQuery.data?.creators.map((creator) => (
                  <Link
                    key={creator.id}
                    to={`/u/${creator.username}`}
                    className="flex items-center gap-3.5 px-4 py-3 transition-colors hover:bg-[var(--bg-subtle)]"
                  >
                    <Avatar src={creator.avatarUrl} name={creator.displayName} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14px] font-medium text-[var(--text-primary)]">
                        {creator.displayName}
                      </div>
                      <div className="truncate text-[12px] text-[var(--text-muted)]">
                        @{creator.username}
                        {creator.city ? ` · ${creator.city}` : ''}
                      </div>
                    </div>
                    <span className="text-[12px] text-[var(--text-secondary)]">
                      {formatCompactCount(creator.followersCount)}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}

          {/* Editorial Media Grid */}
          {(exploreQuery.data?.posts.length ?? 0) > 0 ? (
            <ExploreGrid posts={exploreQuery.data!.posts} onSelectPost={setSelectedPost} />
          ) : null}

          {(exploreQuery.data?.posts.length ?? 0) === 0 &&
          (exploreQuery.data?.creators.length ?? 0) === 0 ? (
            <EmptyState
              title="No matching results"
              description="Try another keyword, city, or clear your category filter."
            />
          ) : null}
        </div>
      )}

      {/* Selected Explore Post Detail Modal (routes to Post Studio or Feed Controls) */}
      <Modal
        open={Boolean(selectedPost)}
        onClose={() => setSelectedPost(null)}
        title={selectedPost ? `@${selectedPost.author.username}` : 'Post'}
      >
        {selectedPost ? (
          <PostCard
            post={selectedPost}
            onPostUpdated={setSelectedPost}
            onPostDeleted={() => setSelectedPost(null)}
          />
        ) : null}
      </Modal>
    </div>
  );
}
