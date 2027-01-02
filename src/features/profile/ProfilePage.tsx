import { useCallback, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, ChevronDown, Film, Grid, Lock, Plus, X } from 'lucide-react';
import type { PostItem, StyliqPillar } from '@/contracts';
import { t } from '@/lib/i18n';
import { projectXService } from '@/services/projectXService';
import { useAppStore } from '@/stores/appStore';
import { Button } from '@/components/ui/Primitives';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, ErrorState } from '@/components/feedback/FeedbackStates';
import { getPillarLabel, getPostPillar } from '@/features/home/pillars';
import { PostCard } from '@/features/interactions/PostCard';
import { ReportModal } from '@/features/safety/ReportModal';
import { ProfileHeader } from './ProfileHeader';
import { MediaGrid } from './MediaGrid';
import { PostsFilterSlider } from './PostsFilterSlider';

function parsePillarParam(raw: string | null): StyliqPillar | null {
  if (raw === 'people' || raw === 'places' || raw === 'life') return raw;
  return null;
}

export function ProfilePage() {
  const { username } = useParams<{ username?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeUserId = useAppStore((s) => s.activeUserId);
  const language = useAppStore((s) => s.language);
  const pushToast = useAppStore((s) => s.pushToast);
  const setCreateModalOpen = useAppStore((s) => s.setCreateModalOpen);
  const queryClient = useQueryClient();

  const tabContainerRef = useRef<HTMLDivElement>(null);
  const postsTriggerRef = useRef<HTMLButtonElement>(null);

  const [activeTab, setActiveTab] = useState<'posts' | 'motion' | 'saved'>('posts');
  const [sliderOpen, setSliderOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [selectedPost, setSelectedPost] = useState<PostItem | null>(null);

  const activeCategory = parsePillarParam(searchParams.get('category'));

  const setCategoryFilter = useCallback(
    (next: StyliqPillar | null) => {
      const params = new URLSearchParams(searchParams);
      if (next) {
        params.set('category', next);
      } else {
        params.delete('category');
      }
      setSearchParams(params, { replace: true });
      if (activeTab === 'saved') {
        setActiveTab('posts');
      }
    },
    [activeTab, searchParams, setSearchParams],
  );

  const handleCloseSlider = useCallback(() => {
    setSliderOpen(false);
    postsTriggerRef.current?.focus();
  }, []);

  const handleSelectPost = useCallback((post: PostItem) => {
    setSelectedPost(post);
  }, []);

  const currentUserQuery = useQuery({
    queryKey: ['me', activeUserId],
    queryFn: () => projectXService.getCurrentUser(activeUserId),
  });

  const targetUsername = username ?? currentUserQuery.data?.username ?? 'aarav_mehta';

  const profileQuery = useQuery({
    queryKey: ['profile', activeUserId, targetUsername],
    queryFn: () => projectXService.getProfileByUsername(activeUserId, targetUsername),
  });

  const archivedQuery = useQuery({
    queryKey: ['archived-posts', activeUserId],
    queryFn: () => projectXService.getArchivedPosts(activeUserId!),
    enabled: Boolean(archiveOpen && activeUserId),
  });

  const [editName, setEditName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editPrivacy, setEditPrivacy] = useState<'public' | 'private'>('public');

  const categoryCounts = useMemo(() => {
    const counts: Record<StyliqPillar, number> = { people: 0, places: 0, life: 0 };
    for (const p of profileQuery.data?.posts ?? []) {
      counts[getPostPillar(p)] += 1;
    }
    return counts;
  }, [profileQuery.data?.posts]);

  if (profileQuery.isLoading) {
    return (
      <div className="space-y-6 py-4">
        <div className="flex flex-col items-center gap-3 sm:flex-row sm:gap-6">
          <div className="shimmer-bg h-20 w-20 rounded-full" />
          <div className="space-y-2">
            <div className="shimmer-bg h-5 w-40 rounded-full" />
            <div className="shimmer-bg h-3.5 w-28 rounded-full" />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="shimmer-bg aspect-[4/5] rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (profileQuery.isError) {
    return (
      <ErrorState
        title="Could not load profile"
        message="Please check your connection and try again."
        onRetry={() => profileQuery.refetch()}
      />
    );
  }

  const data = profileQuery.data;
  if (!data) {
    return (
      <EmptyState
        title="Profile not found"
        description="This account may have changed its username or been deleted."
        action={
          <Link to="/explore">
            <Button variant="secondary">Explore creators</Button>
          </Link>
        }
      />
    );
  }

  const { profile, relationship, posts, savedPosts } = data;
  const isOwner = activeUserId === profile.id;
  const isPrivateLocked =
    profile.privacy === 'private' && !isOwner && !relationship.isFollowing;

  const filteredPosts = activeCategory
    ? posts.filter((p) => getPostPillar(p) === activeCategory)
    : posts;

  const displayedPosts =
    activeTab === 'saved'
      ? savedPosts
      : activeTab === 'motion'
        ? filteredPosts.filter((p) => p.kind === 'motion')
        : filteredPosts;

  const activeCategoryLabel = activeCategory ? getPillarLabel(activeCategory) : null;

  async function handleFollowToggle() {
    if (!activeUserId) {
      pushToast('info', 'Please sign in to follow accounts.');
      return;
    }
    try {
      const result = await projectXService.toggleFollow(activeUserId, profile.id);
      const nextMsg = result.hasPendingFollowRequest
        ? `Follow request sent to @${profile.username}`
        : result.isFollowing
          ? `Following @${profile.username}`
          : `Unfollowed @${profile.username}`;
      pushToast('info', nextMsg);
      await queryClient.invalidateQueries({ queryKey: ['profile'] });
      await queryClient.invalidateQueries({ queryKey: ['feed'] });
    } catch {
      pushToast('error', 'Could not update follow status. Please try again.');
    }
  }

  async function handleBlockToggle() {
    if (!activeUserId) {
      pushToast('info', 'Please sign in to block accounts.');
      return;
    }
    try {
      const blocked = await projectXService.toggleBlock(activeUserId, profile.id);
      pushToast('info', blocked ? `Blocked @${profile.username}` : `Unblocked @${profile.username}`);
      await queryClient.invalidateQueries();
    } catch {
      pushToast('error', 'Could not update block status. Please try again.');
    }
  }

  async function handleMuteToggle() {
    if (!activeUserId) {
      pushToast('info', 'Please sign in to mute accounts.');
      return;
    }
    try {
      const muted = await projectXService.toggleMute(activeUserId, profile.id);
      pushToast('info', muted ? `Muted @${profile.username}` : `Unmuted @${profile.username}`);
      await queryClient.invalidateQueries();
    } catch {
      pushToast('error', 'Could not update mute status. Please try again.');
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!activeUserId) return;
    await projectXService.updateProfile(activeUserId, {
      displayName: editName,
      bio: editBio,
      city: editCity,
      privacy: editPrivacy,
    });
    setEditOpen(false);
    pushToast('success', 'Profile updated');
    await queryClient.invalidateQueries();
  }

  async function handleShareProfile() {
    const url = `${window.location.origin}/u/${profile.username}`;
    if (navigator.clipboard) await navigator.clipboard.writeText(url);
    pushToast('success', 'Profile link copied');
  }

  function handlePostsTabClick() {
    if (activeTab !== 'posts') {
      setActiveTab('posts');
      setSliderOpen(true);
      return;
    }
    setSliderOpen((o) => !o);
  }

  return (
    <div className="space-y-5 pt-4">
      <ProfileHeader
        profile={profile}
        relationship={relationship}
        postsCount={posts.length}
        isOwner={isOwner}
        onEdit={() => {
          setEditName(profile.displayName);
          setEditBio(profile.bio);
          setEditCity(profile.city ?? '');
          setEditPrivacy(profile.privacy);
          setEditOpen(true);
        }}
        onFollowToggle={handleFollowToggle}
        onMuteToggle={handleMuteToggle}
        onBlockToggle={handleBlockToggle}
        onReport={() => setReportOpen(true)}
        onShare={handleShareProfile}
        onOpenArchive={isOwner ? () => setArchiveOpen(true) : undefined}
      />

      {relationship.isBlocked ? (
        <EmptyState
          title="You blocked this account"
          description="Their posts and media remain hidden across your feeds and search."
          action={
            <Button variant="secondary" onClick={handleBlockToggle}>
              Unblock @{profile.username}
            </Button>
          }
        />
      ) : isPrivateLocked ? (
        <EmptyState
          title="This account is private"
          description="Follow request approval is required before viewing posts or Motion clips."
        />
      ) : (
        <>
          <div ref={tabContainerRef} className="relative space-y-2">
            {/* Profile Tab Bar with Prominent Interactive Posts ▾ Trigger */}
            <div
              role="tablist"
              aria-label="Profile content sections"
              className="flex items-stretch border-b border-[var(--border-subtle)]"
            >
              <button
                ref={postsTriggerRef}
                type="button"
                role="tab"
                aria-selected={activeTab === 'posts'}
                aria-expanded={sliderOpen}
                aria-haspopup="true"
                aria-controls="profile-posts-slider"
                onClick={handlePostsTabClick}
                className={`flex min-h-[48px] flex-1 items-center justify-center gap-1.5 border-b-2 px-2 text-[13px] font-semibold transition-colors ${
                  activeTab === 'posts'
                    ? 'border-[var(--text-primary)] text-[var(--text-primary)]'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 transition ${
                    sliderOpen
                      ? 'bg-[var(--accent-fill)] text-[var(--accent-fill-ink)]'
                      : activeTab === 'posts'
                        ? 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-[0_1px_2px_rgba(0,0,0,0.04)]'
                        : ''
                  }`}
                >
                  <Grid className="h-3.5 w-3.5 shrink-0" />
                  <span className="whitespace-nowrap">
                    {activeCategoryLabel ? `Posts · ${activeCategoryLabel}` : 'Posts'}
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                      sliderOpen ? 'rotate-180' : ''
                    }`}
                  />
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'motion'}
                onClick={() => {
                  setActiveTab('motion');
                  setSliderOpen(false);
                }}
                className={`flex min-h-[48px] flex-1 items-center justify-center gap-1.5 border-b-2 text-[13px] font-medium transition-colors ${
                  activeTab === 'motion'
                    ? 'border-[var(--text-primary)] text-[var(--text-primary)]'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Film className="h-4 w-4" />
                Motion
              </button>

              {isOwner ? (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'saved'}
                  onClick={() => {
                    setActiveTab('saved');
                    setSliderOpen(false);
                  }}
                  className={`flex min-h-[48px] flex-1 items-center justify-center gap-1.5 border-b-2 text-[13px] font-medium transition-colors ${
                    activeTab === 'saved'
                      ? 'border-[var(--text-primary)] text-[var(--text-primary)]'
                      : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Bookmark className="h-4 w-4" />
                  Saved
                </button>
              ) : null}
            </div>

            {/* Expandable Category Slider */}
            <PostsFilterSlider
              open={sliderOpen}
              onClose={handleCloseSlider}
              containerRef={tabContainerRef}
              activeCategory={activeCategory}
              totalCount={posts.length}
              categoryCounts={categoryCounts}
              onSelectCategory={setCategoryFilter}
            />

            {/* Compact active filter summary pill when slider is collapsed */}
            {!sliderOpen && activeCategoryLabel && activeTab !== 'saved' ? (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setCategoryFilter(null)}
                  aria-label={`Clear ${activeCategoryLabel} category filter`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                >
                  <span>Filtered by: {activeCategoryLabel}</span>
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}
          </div>

          {activeTab === 'saved' && isOwner ? (
            <p className="text-xs text-[var(--text-muted)]">
              <Lock className="mr-1 inline h-3.5 w-3.5" />
              {t(language, 'savedOnlyOwner')}
            </p>
          ) : null}

          {displayedPosts.length === 0 ? (
            <EmptyState
              title={
                activeCategory && activeCategoryLabel && activeTab !== 'saved'
                  ? `No ${activeCategoryLabel} posts yet`
                  : 'No posts yet'
              }
              description={
                activeTab === 'saved'
                  ? 'Bookmark posts from Home or Explore to revisit them privately.'
                  : activeCategory && activeCategoryLabel && isOwner
                    ? `Share your first ${activeCategoryLabel} photo or Motion, or switch back to All Posts.`
                    : 'Moments shared here will appear in chronological order.'
              }
              action={
                activeCategory && activeCategoryLabel && activeTab !== 'saved' ? (
                  <div className="flex flex-wrap justify-center gap-2">
                    {isOwner ? (
                      <Button
                        size="sm"
                        onClick={() => setCreateModalOpen(true, activeCategory)}
                        className="rounded-full"
                      >
                        <Plus className="h-4 w-4" />
                        Create in {activeCategoryLabel}
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setCategoryFilter(null)}
                      className="rounded-full"
                    >
                      View all posts
                    </Button>
                  </div>
                ) : undefined
              }
            />
          ) : (
            <MediaGrid posts={displayedPosts} onSelectPost={handleSelectPost} />
          )}
        </>
      )}

      {/* Selected Post Preview Modal */}
      <Modal
        open={Boolean(selectedPost)}
        onClose={() => setSelectedPost(null)}
        title={selectedPost ? `@${selectedPost.author.username}` : 'Post'}
      >
        {selectedPost ? (
          <PostCard
            post={selectedPost}
            onFilterCategory={(pillar) => {
              setSelectedPost(null);
              setCategoryFilter(pillar);
            }}
            onCategoryChanged={(nextPillar) => {
              setSelectedPost((prev) => (prev ? { ...prev, pillar: nextPillar } : prev));
            }}
            onPostUpdated={(updated) => {
              if (updated.settingsSummary?.archivedAt && !archiveOpen) {
                setSelectedPost(null);
              } else {
                setSelectedPost(updated);
              }
            }}
            onPostDeleted={() => setSelectedPost(null)}
          />
        ) : null}
      </Modal>

      {/* Owner-only Archive Modal (Entry Point D) */}
      <Modal
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        title="Archived posts"
      >
        {archivedQuery.isLoading ? (
          <div className="grid grid-cols-3 gap-2">
            <div className="shimmer-bg aspect-[4/5] rounded-xl" />
            <div className="shimmer-bg aspect-[4/5] rounded-xl" />
          </div>
        ) : (archivedQuery.data?.length ?? 0) === 0 ? (
          <p className="py-8 text-center text-sm text-[var(--text-muted)]">
            No archived posts yet. Posts you archive from Post studio appear here privately.
          </p>
        ) : (
          <MediaGrid
            posts={archivedQuery.data ?? []}
            onSelectPost={(post) => {
              setArchiveOpen(false);
              setSelectedPost(post);
            }}
          />
        )}
      </Modal>

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit profile">
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div>
            <label htmlFor="edit-name" className="mb-1 block text-sm font-medium">
              Display name
            </label>
            <input
              id="edit-name"
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              required
              className="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="edit-city" className="mb-1 block text-sm font-medium">
              City
            </label>
            <input
              id="edit-city"
              type="text"
              value={editCity}
              onChange={(e) => setEditCity(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="edit-bio" className="mb-1 block text-sm font-medium">
              Bio
            </label>
            <textarea
              id="edit-bio"
              rows={3}
              value={editBio}
              onChange={(e) => setEditBio(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="edit-privacy" className="mb-1 block text-sm font-medium">
              Account privacy
            </label>
            <select
              id="edit-privacy"
              value={editPrivacy}
              onChange={(e) => setEditPrivacy(e.target.value as 'public' | 'private')}
              className="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm"
            >
              <option value="public">Public (anyone can view public posts)</option>
              <option value="private">Private (approved followers only)</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save changes</Button>
          </div>
        </form>
      </Modal>

      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        targetType="account"
        targetId={profile.id}
        targetLabel={`@${profile.username}`}
      />
    </div>
  );
}
