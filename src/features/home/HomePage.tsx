import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { t } from '@/lib/i18n';
import { projectXService } from '@/services/projectXService';
import { useAppStore } from '@/stores/appStore';
import { AppHeader } from '@/components/layout/AppHeader';
import { Button } from '@/components/ui/Primitives';
import { EmptyState, ErrorState, PostSkeleton } from '@/components/feedback/FeedbackStates';
import { PostCard } from '@/features/interactions/PostCard';
import { CategoryTabs } from './CategoryTabs';
import { getPillarLabel, matchesStyliqPillar } from './pillars';

export function HomePage() {
  const activeUserId = useAppStore((s) => s.activeUserId);
  const feedMode = useAppStore((s) => s.feedMode);
  const setFeedMode = useAppStore((s) => s.setFeedMode);
  const activePillar = useAppStore((s) => s.activePillar);
  const setActivePillar = useAppStore((s) => s.setActivePillar);
  const setCreateModalOpen = useAppStore((s) => s.setCreateModalOpen);
  const language = useAppStore((s) => s.language);

  const loadMoreRef = useRef<HTMLDivElement>(null);

  const notifQuery = useQuery({
    queryKey: ['notifications', activeUserId],
    queryFn: () => projectXService.getNotifications(),
    enabled: Boolean(activeUserId),
  });

  const feedQuery = useInfiniteQuery({
    queryKey: ['feed', activeUserId, feedMode],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      projectXService.getFeed(
        {
          viewerId: activeUserId,
          mode: feedMode,
          cursor: pageParam,
          limit: 3,
        },
        signal,
      ),
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.nextCursor : undefined),
  });

  // Independent scroll restoration per pillar and Following feed
  const scrollKey = `scroll_styliq_${feedMode}_${activePillar}`;
  useEffect(() => {
    const saved = sessionStorage.getItem(scrollKey);
    if (saved) {
      window.scrollTo(0, Number.parseInt(saved, 10) || 0);
    }
    const onScroll = () => {
      sessionStorage.setItem(scrollKey, String(window.scrollY));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [scrollKey]);

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = feedQuery;
  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || !hasNextPage) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && hasNextPage && !isFetchingNextPage) {
          void fetchNextPage();
        }
      },
      { rootMargin: '250px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const allLoadedPosts = feedQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const visiblePosts =
    feedMode === 'following'
      ? allLoadedPosts
      : allLoadedPosts.filter((p) => matchesStyliqPillar(p.category, activePillar, p.pillar));

  const hasUnread = (notifQuery.data ?? []).some((n) => !n.read);
  const activePillarLabel = getPillarLabel(activePillar);

  return (
    <div>
      <AppHeader
        hasUnreadNotifications={hasUnread}
        onWordmarkClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      />

      <CategoryTabs
        activePillar={activePillar}
        feedMode={feedMode}
        onSelectPillar={(pillar) => {
          setFeedMode('for-you');
          setActivePillar(pillar);
        }}
        onToggleFollowing={() => {
          setFeedMode(feedMode === 'following' ? 'for-you' : 'following');
        }}
      />

      {feedQuery.isLoading ? (
        <div className="space-y-5 px-3 pt-5 sm:px-0">
          <PostSkeleton />
          <PostSkeleton />
        </div>
      ) : feedQuery.isError ? (
        <div className="px-3 pt-5 sm:px-0">
          <ErrorState
            title={t(language, 'feedErrorTitle')}
            message={
              feedQuery.error instanceof Error
                ? feedQuery.error.message
                : 'Network error while fetching posts.'
            }
            onRetry={() => feedQuery.refetch()}
          />
        </div>
      ) : visiblePosts.length === 0 ? (
        <div className="space-y-4 px-3 pt-6 sm:px-0">
          <EmptyState
            title={
              feedMode === 'following'
                ? t(language, 'feedEmptyTitle')
                : `No posts in ${activePillarLabel} yet`
            }
            description={
              feedMode === 'following'
                ? t(language, 'feedEmptyBody')
                : feedQuery.hasNextPage
                  ? `Load older posts to check for ${activePillarLabel}, or share the first fresh frame.`
                  : `Be the first creator to post a photo or Motion in ${activePillarLabel}.`
            }
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {feedMode === 'following' ? (
                  <Link to="/explore">
                    <Button variant="secondary">Open Explore</Button>
                  </Link>
                ) : (
                  <>
                    {feedQuery.hasNextPage ? (
                      <Button
                        variant="secondary"
                        onClick={() => void feedQuery.fetchNextPage()}
                        loading={feedQuery.isFetchingNextPage}
                      >
                        Load older posts
                      </Button>
                    ) : null}
                    <Button onClick={() => setCreateModalOpen(true)}>
                      <Plus className="h-4 w-4" />
                      Post to {activePillarLabel}
                    </Button>
                  </>
                )}
              </div>
            }
          />
        </div>
      ) : (
        <div className="space-y-5 px-3 pt-5 sm:px-0">
          {visiblePosts.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}

          <div ref={loadMoreRef} className="pb-6 pt-2 text-center">
            {feedQuery.isFetchingNextPage ? (
              <PostSkeleton />
            ) : feedQuery.hasNextPage ? (
              <Button variant="secondary" size="sm" onClick={() => feedQuery.fetchNextPage()}>
                Load older posts
              </Button>
            ) : (
              <p className="text-xs text-[var(--text-muted)]">You are caught up.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
