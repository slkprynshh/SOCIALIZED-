import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, Film, Grid, Lock } from 'lucide-react';
import type { PostItem } from '@/contracts';
import { t } from '@/lib/i18n';
import { projectXService } from '@/services/projectXService';
import { useAppStore } from '@/stores/appStore';
import { Button, Card } from '@/components/ui/Primitives';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, ErrorState } from '@/components/feedback/FeedbackStates';
import { PostCard } from '@/features/interactions/PostCard';
import { ReportModal } from '@/features/safety/ReportModal';
import { ProfileHeader } from './ProfileHeader';
import { MediaGrid } from './MediaGrid';

export function ProfilePage() {
  const { username } = useParams<{ username?: string }>();
  const activeUserId = useAppStore((s) => s.activeUserId);
  const language = useAppStore((s) => s.language);
  const pushToast = useAppStore((s) => s.pushToast);
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<'posts' | 'motion' | 'saved'>('posts');
  const [editOpen, setEditOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [selectedPost, setSelectedPost] = useState<PostItem | null>(null);

  const currentUserQuery = useQuery({
    queryKey: ['me', activeUserId],
    queryFn: () => projectXService.getCurrentUser(activeUserId),
  });

  const targetUsername = username ?? currentUserQuery.data?.username ?? 'aarav_mehta';

  const profileQuery = useQuery({
    queryKey: ['profile', activeUserId, targetUsername],
    queryFn: () => projectXService.getProfileByUsername(activeUserId, targetUsername),
  });

  const [editName, setEditName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editPrivacy, setEditPrivacy] = useState<'public' | 'private'>('public');

  if (profileQuery.isLoading) {
    return (
      <div className="space-y-6 animate-pulse py-4">
        <div className="flex flex-col items-center gap-3 sm:flex-row sm:gap-6">
          <div className="h-20 w-20 rounded-full bg-[var(--bg-card)]" />
          <div className="space-y-2">
            <div className="h-5 w-40 rounded bg-[var(--bg-card)]" />
            <div className="h-3.5 w-28 rounded bg-[var(--bg-card)]" />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="aspect-[4/5] rounded-[12px] bg-[var(--bg-card)]" />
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

  const displayedPosts =
    activeTab === 'saved'
      ? savedPosts
      : activeTab === 'motion'
        ? posts.filter((p) => p.kind === 'motion')
        : posts;

  async function handleFollowToggle() {
    if (!activeUserId) return;
    await projectXService.toggleFollow(activeUserId, profile.id);
    await queryClient.invalidateQueries({ queryKey: ['profile'] });
    await queryClient.invalidateQueries({ queryKey: ['feed'] });
  }

  async function handleBlockToggle() {
    if (!activeUserId) return;
    const blocked = await projectXService.toggleBlock(activeUserId, profile.id);
    pushToast('info', blocked ? `Blocked @${profile.username}` : `Unblocked @${profile.username}`);
    await queryClient.invalidateQueries();
  }

  async function handleMuteToggle() {
    if (!activeUserId) return;
    const muted = await projectXService.toggleMute(activeUserId, profile.id);
    pushToast('info', muted ? `Muted @${profile.username}` : `Unmuted @${profile.username}`);
    await queryClient.invalidateQueries();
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

  return (
    <div className="space-y-5 pt-2">
      <Card className="p-5 sm:p-6">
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
        />
      </Card>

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
          <div
            role="tablist"
            aria-label="Profile content sections"
            className="flex border-b border-[var(--border-subtle)]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'posts'}
              onClick={() => setActiveTab('posts')}
              className={`flex min-h-[44px] flex-1 items-center justify-center gap-1.5 border-b-2 text-[13px] font-medium transition-colors ${
                activeTab === 'posts'
                  ? 'border-[var(--accent-primary)] text-[var(--accent-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Grid className="h-4 w-4" />
              Posts
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'motion'}
              onClick={() => setActiveTab('motion')}
              className={`flex min-h-[44px] flex-1 items-center justify-center gap-1.5 border-b-2 text-[13px] font-medium transition-colors ${
                activeTab === 'motion'
                  ? 'border-[var(--accent-primary)] text-[var(--accent-primary)]'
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
                onClick={() => setActiveTab('saved')}
                className={`flex min-h-[44px] flex-1 items-center justify-center gap-1.5 border-b-2 text-[13px] font-medium transition-colors ${
                  activeTab === 'saved'
                    ? 'border-[var(--accent-primary)] text-[var(--accent-primary)]'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Bookmark className="h-4 w-4" />
                Saved
              </button>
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
              title="No posts yet"
              description={
                activeTab === 'saved'
                  ? 'Bookmark posts from Home or Explore to revisit them privately.'
                  : 'Moments shared here will appear in chronological order.'
              }
            />
          ) : (
            <MediaGrid posts={displayedPosts} onSelectPost={setSelectedPost} />
          )}
        </>
      )}

      {/* Selected Post Preview Modal */}
      <Modal
        open={Boolean(selectedPost)}
        onClose={() => setSelectedPost(null)}
        title={selectedPost ? `@${selectedPost.author.username}` : 'Post'}
      >
        {selectedPost ? <PostCard post={selectedPost} /> : null}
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
              className="min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm"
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
              className="min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm"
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
              className="w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3 text-sm"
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
              className="min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm"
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
