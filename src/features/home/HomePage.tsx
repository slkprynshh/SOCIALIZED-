import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useWindowVirtualizer } from '@tanstack/react-virtual';
import { Plus } from 'lucide-react';
import type { PostItem, StyliqPillar } from '@/contracts';
import { t } from '@/lib/i18n';
import { projectXService } from '@/services/projectXService';
import { useAppStore } from '@/stores/appStore';
import { AppHeader } from '@/components/layout/AppHeader';
import { Button } from '@/components/ui/Primitives';
import { EmptyState, ErrorState, PostSkeleton } from '@/components/feedback/FeedbackStates';
import { PostCard } from '@/features/interactions/PostCard';
import { CategoryTabs } from './CategoryTabs';
import { getPillarLabel, matchesStyliqPillar } from './pillars';

const VIRTUALIZE_THRESHOLD = 30;

function VirtualizedFeedList({ posts }: { posts: PostItem[] }) {
  const listRef = useRef<HTMLDivElement>(null);

  const virtualizer = useWindowVirtualizer({
    count: posts.length,
    estimateSize: () => 640,
    overscan: 3,
    scrollMargin: listRef.current?.offsetTop ?? 0,
    measureElement: (el) => el.getBoundingClientRect().height,
  });

  const virtualItems = virtualizer.getVirtualItems();

  return (
    <div
      ref={listRef}
      className="scroll-anchor relative w-full"
      style={{ height: `${virtualizer.getTotalSize()}px` }}
    >
      {virtualItems.map((virtualRow) => {
        const post = posts[virtualRow.index]!;
        return (
          <div
            key={post.id}
            data-index={virtualRow.index}
            ref={virtualizer.measureElement}
            className="absolute left-0 top-0 w-full pb-5 will-change-transform"
            style={{
              transform: `translate3d(0, ${virtualRow.start - virtualizer.options.scrollMargin}px, 0)`,
            }}
          >
            <PostCard post={post} priority={virtualRow.index === 0} />
          </div>
        );
      })}
    </div>
  );
}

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

  // Independent throttled scroll restoration (avoids synchronous sessionStorage writes per frame)
  const scrollKey = `scroll_styliq_${feedMode}_${activePillar}`;
  useEffect(() => {
    const saved = sessionStorage.getItem(scrollKey);
    if (saved) {
      window.scrollTo(0, Number.parseInt(saved, 10) || 0);
    }

    let rafId = 0;
    let timerId = 0;
    const persistScroll = () => {
      sessionStorage.setItem(scrollKey, String(Math.round(window.scrollY)));
    };
    const onScroll = () => {
      if (timerId) return;
      timerId = window.setTimeout(() => {
        timerId = 0;
        rafId = window.requestAnimationFrame(persistScroll);
      }, 150);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pagehide', persistScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pagehide', persistScroll);
      if (timerId) window.clearTimeout(timerId);
      if (rafId) window.cancelAnimationFrame(rafId);
      persistScroll();
    };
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
      { rootMargin: '600px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const allLoadedPosts = useMemo(
    () => feedQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [feedQuery.data?.pages],
  );
  const visiblePosts = useMemo(
    () =>
      feedMode === 'following'
        ? allLoadedPosts
        : allLoadedPosts.filter((p) => matchesStyliqPillar(p.category, activePillar, p.pillar)),
    [activePillar, allLoadedPosts, feedMode],
  );

  const hasUnread = useMemo(
    () => (notifQuery.data ?? []).some((n) => !n.read),
    [notifQuery.data],
  );
  const activePillarLabel = getPillarLabel(activePillar);

  const handleSelectPillar = useCallback(
    (pillar: StyliqPillar) => {
      setFeedMode('for-you');
      setActivePillar(pillar);
    },
    [setActivePillar, setFeedMode],
  );

  const handleToggleFollowing = useCallback(() => {
    setFeedMode(feedMode === 'following' ? 'for-you' : 'following');
  }, [feedMode, setFeedMode]);

  const handleWordmarkClick = useCallback(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  return (
    <div className="scroll-anchor min-h-[100dvh]">
      <AppHeader hasUnreadNotifications={hasUnread} onWordmarkClick={handleWordmarkClick} />

      <CategoryTabs
        activePillar={activePillar}
        feedMode={feedMode}
        onSelectPillar={handleSelectPillar}
        onToggleFollowing={handleToggleFollowing}
      />

      {feedQuery.isLoading ? (
        <div className="space-y-5 pt-5">
          <PostSkeleton />
          <PostSkeleton />
        </div>
      ) : feedQuery.isError ? (
        <div className="pt-5">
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
        <div className="space-y-4 pt-6">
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
        <div className="pt-5">
          {visiblePosts.length > VIRTUALIZE_THRESHOLD ? (
            <VirtualizedFeedList posts={visiblePosts} />
          ) : (
            <div className="space-y-5">
              {visiblePosts.map((post, index) => (
                <PostCard key={post.id} post={post} priority={index === 0} />
              ))}
            </div>
          )}

          <div ref={loadMoreRef} className="min-h-[60px] pb-6 pt-5 text-center">
            {feedQuery.isFetchingNextPage ? (
              <PostSkeleton />
            ) : feedQuery.hasNextPage ? (
              <Button variant="secondary" size="sm" onClick={() => feedQuery.fetchNextPage()}>
                Load older posts
              </Button>
            ) : (
              <div className="mx-auto max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-5 py-4 text-center">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  You&apos;re all caught up
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Showing {feedMode === 'following' ? 'chronological posts from accounts you follow' : `recent ${activePillarLabel} posts`}.
                </p>
                <div className="mt-3 flex justify-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                  >
                    Back to top
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
