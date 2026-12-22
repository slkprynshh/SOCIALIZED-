import { Suspense, lazy, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  ArchiveRestore,
  Bookmark,
  ChartNoAxesColumn,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crop,
  Layers,
  Link2,
  MessageCircle,
  Pencil,
  Pin,
  PinOff,
  QrCode,
  Share2,
  Trash2,
  UsersRound,
  X,
} from 'lucide-react';
import type { CoverCrop, PostItem, PostSettings, PostVisibility, StyliqPillar } from '@/contracts';
import { projectXService } from '@/services/projectXService';
import { useAppStore } from '@/stores/appStore';
import { PostPreviewCard } from './PostPreviewCard';
import { PostDeleteDialog } from './PostDeleteDialog';
import { InteractionControlsScreen } from '../screens/InteractionControlsScreen';
import { VisibilityAudienceScreen } from '../screens/VisibilityAudienceScreen';
import { EditPostScreen } from '../screens/EditPostScreen';
import { ManageCommentsScreen } from '../screens/ManageCommentsScreen';
import { AdjustCoverScreen } from '../screens/AdjustCoverScreen';

const PostInsightsScreen = lazy(() => import('../screens/PostInsightsScreen'));
const PostQRCodeScreen = lazy(() => import('../screens/PostQRCodeScreen'));

type StudioScreen =
  | 'home'
  | 'edit'
  | 'insights'
  | 'visibility'
  | 'interactions'
  | 'comments'
  | 'cover'
  | 'qr';

const SCREEN_META: Record<StudioScreen, { title: string; subtitle: string }> = {
  home: { title: 'Post studio', subtitle: 'Manage, edit and control your post.' },
  edit: { title: 'Edit post', subtitle: 'Update caption, location, alt text and category.' },
  insights: { title: 'Post insights', subtitle: 'Measured performance from backend records.' },
  visibility: {
    title: 'Visibility & audience',
    subtitle: 'Control who can view and discover this post.',
  },
  interactions: {
    title: 'Interaction controls',
    subtitle: 'Set how people can engage with this post.',
  },
  comments: { title: 'Manage comments', subtitle: 'Review or remove comments on this post.' },
  cover: { title: 'Adjust cover', subtitle: 'Non-destructive profile-grid preview.' },
  qr: { title: 'Post QR code', subtitle: 'Share a canonical link respecting privacy rules.' },
};

interface PostStudioSheetProps {
  open: boolean;
  post: PostItem;
  onClose: () => void;
  onPostUpdated?: (post: PostItem) => void;
  onPostDeleted?: (postId: string) => void;
}

export function PostStudioSheet({
  open,
  post: initialPost,
  onClose,
  onPostUpdated,
  onPostDeleted,
}: PostStudioSheetProps) {
  const activeUserId = useAppStore((s) => s.activeUserId);
  const pushToast = useAppStore((s) => s.pushToast);
  const queryClient = useQueryClient();

  const titleId = useId();
  const sheetRef = useRef<HTMLDivElement>(null);
  const dragStartY = useRef<number | null>(null);

  const [post, setPost] = useState<PostItem>(initialPost);
  const [screen, setScreen] = useState<StudioScreen>('home');
  const [manageExpanded, setManageExpanded] = useState(true);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);

  useEffect(() => {
    setPost(initialPost);
  }, [initialPost]);

  useEffect(() => {
    if (!open) {
      setScreen('home');
      setDeleteOpen(false);
      setDragOffsetY(0);
      return;
    }
    const prevFocused = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    sheetRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (deleteOpen) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        if (screen !== 'home') {
          setScreen(screen === 'comments' ? 'interactions' : 'home');
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      prevFocused?.focus?.();
    };
  }, [open, onClose, screen, deleteOpen]);

  const settingsQuery = useQuery({
    queryKey: ['post-settings', post.id],
    queryFn: () => projectXService.getPostSettings(activeUserId!, post.id),
    enabled: Boolean(open && activeUserId && activeUserId === post.author.id),
  });

  if (!open) return null;

  const settings: PostSettings = settingsQuery.data ?? {
    postId: post.id,
    visibility: post.visibility,
    commentsEnabled: post.settingsSummary?.commentsEnabled ?? true,
    showLikeCount: post.settingsSummary?.showLikeCount ?? true,
    showShareCount: post.settingsSummary?.showShareCount ?? true,
    reuseEnabled: post.settingsSummary?.reuseEnabled ?? false,
    hideLocation: false,
    hideFromDiscovery: false,
    archivedAt: post.settingsSummary?.archivedAt ?? null,
    pinnedAt: post.settingsSummary?.pinnedAt ?? null,
    pinPosition: (post.settingsSummary?.pinPosition as 1 | 2 | 3 | null) ?? null,
    coverMediaId: post.settingsSummary?.coverMediaId ?? post.media[0]?.id ?? null,
    coverCrop: null,
    updatedAt: post.createdAt,
  };

  const isArchived = Boolean(settings.archivedAt);
  const isPinned = Boolean(settings.pinnedAt);
  const meta = SCREEN_META[screen];
  const canonicalUrl =
    post.kind === 'motion'
      ? `${window.location.origin}/motion#${post.id}`
      : `${window.location.origin}/u/${post.author.username}#${post.id}`;

  async function invalidateAll() {
    await queryClient.invalidateQueries({ queryKey: ['feed'] });
    await queryClient.invalidateQueries({ queryKey: ['motion'] });
    await queryClient.invalidateQueries({ queryKey: ['profile'] });
    await queryClient.invalidateQueries({ queryKey: ['explore'] });
    await queryClient.invalidateQueries({ queryKey: ['post-settings', post.id] });
    await queryClient.invalidateQueries({ queryKey: ['archived-posts'] });
  }

  async function updateSetting(
    key:
      | 'visibility'
      | 'commentsEnabled'
      | 'showLikeCount'
      | 'showShareCount'
      | 'reuseEnabled'
      | 'hideLocation'
      | 'hideFromDiscovery',
    value: boolean | PostVisibility,
  ) {
    if (!activeUserId) return;
    const prevSettings = settings;
    setPendingKey(key);
    queryClient.setQueryData<PostSettings>(['post-settings', post.id], {
      ...prevSettings,
      [key]: value,
    });

    try {
      const updated = await projectXService.updatePostSettings(activeUserId, post.id, {
        [key]: value,
      });
      queryClient.setQueryData<PostSettings>(['post-settings', post.id], updated);
      if (key === 'visibility') {
        const nextPost = { ...post, visibility: updated.visibility };
        setPost(nextPost);
        onPostUpdated?.(nextPost);
      }
      await invalidateAll();
      pushToast('success', 'Setting updated');
    } catch (err) {
      // Roll back optimistic state on server failure
      queryClient.setQueryData<PostSettings>(['post-settings', post.id], prevSettings);
      pushToast('error', err instanceof Error ? err.message : 'Could not save setting');
    } finally {
      setPendingKey(null);
    }
  }

  async function handleSaveEdit(patch: {
    caption: string;
    locationLabel: string | null;
    altText: string;
    pillar: StyliqPillar;
    category: PostItem['category'];
  }) {
    if (!activeUserId) return;
    setPendingKey('edit');
    try {
      const updated = await projectXService.updatePostDetails(activeUserId, post.id, patch);
      setPost(updated);
      onPostUpdated?.(updated);
      await invalidateAll();
      pushToast('success', 'Post updated');
      setScreen('home');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not update post');
    } finally {
      setPendingKey(null);
    }
  }

  async function handleArchiveToggle() {
    if (!activeUserId) return;
    setPendingKey('archive');
    try {
      const updated = isArchived
        ? await projectXService.restorePost(activeUserId, post.id)
        : await projectXService.archivePost(activeUserId, post.id);
      setPost(updated);
      onPostUpdated?.(updated);
      await invalidateAll();
      pushToast('info', isArchived ? 'Post restored to profile' : 'Post moved to archive');
      onClose();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not update archive status');
    } finally {
      setPendingKey(null);
    }
  }

  async function handlePinToggle() {
    if (!activeUserId) return;
    setPendingKey('pin');
    try {
      const updated = await projectXService.setPostPin(activeUserId, post.id, !isPinned);
      setPost(updated);
      onPostUpdated?.(updated);
      await invalidateAll();
      pushToast('success', isPinned ? 'Unpinned from profile' : 'Pinned to profile');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not update pin state');
    } finally {
      setPendingKey(null);
    }
  }

  async function handleSaveCover(patch: { coverMediaId: string; coverCrop: CoverCrop }) {
    if (!activeUserId) return;
    setPendingKey('cover');
    try {
      const next = await projectXService.updatePostCover(activeUserId, post.id, patch);
      queryClient.setQueryData<PostSettings>(['post-settings', post.id], next);
      await invalidateAll();
      pushToast('success', 'Cover preview updated');
      setScreen('home');
    } catch {
      pushToast('error', 'Could not update cover');
    } finally {
      setPendingKey(null);
    }
  }

  async function handleSaveToCollection() {
    try {
      const updated = await projectXService.toggleSave(post.id);
      setPost(updated);
      onPostUpdated?.(updated);
      await invalidateAll();
      pushToast(
        'info',
        updated.viewerState.saved ? 'Saved to your private collection' : 'Removed from saved',
      );
    } catch {
      pushToast('error', 'Could not update saved state');
    }
  }

  async function handleCopyLink() {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(canonicalUrl);
      pushToast('success', 'Post link copied');
    }
  }

  async function handleShare() {
    try {
      if (navigator.share) {
        await navigator.share({ title: post.caption || 'Shared post', url: canonicalUrl });
      } else {
        await handleCopyLink();
      }
      await projectXService.incrementShare(post.id);
      await invalidateAll();
    } catch {
      // Share cancelled
    }
  }

  async function handleConfirmDelete() {
    if (!activeUserId) return;
    setDeleting(true);
    try {
      await projectXService.deletePost(activeUserId, post.id);
      await invalidateAll();
      pushToast('info', 'Post deleted');
      setDeleteOpen(false);
      onPostDeleted?.(post.id);
      onClose();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not delete post');
    } finally {
      setDeleting(false);
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 backdrop-blur-[1px] sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="safe-bottom flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-[28px] border shadow-2xl outline-none transition-transform duration-200 ease-out sm:max-w-[480px] sm:rounded-[24px]"
        style={{
          backgroundColor: 'var(--studio-sheet)',
          borderColor: 'var(--studio-border)',
          color: 'var(--studio-ink)',
          transform: dragOffsetY > 0 ? `translateY(${dragOffsetY}px)` : undefined,
        }}
      >
        {/* Drag Handle (Swipe down to dismiss on mobile) */}
        <div
          className="flex shrink-0 cursor-grab justify-center pb-[14px] pt-[10px] sm:hidden"
          onTouchStart={(e) => {
            dragStartY.current = e.touches[0]?.clientY ?? null;
          }}
          onTouchMove={(e) => {
            if (dragStartY.current === null) return;
            const delta = (e.touches[0]?.clientY ?? 0) - dragStartY.current;
            if (delta > 0) setDragOffsetY(delta);
          }}
          onTouchEnd={() => {
            if (dragOffsetY > 90) {
              onClose();
            } else {
              setDragOffsetY(0);
            }
            dragStartY.current = null;
          }}
        >
          <span
            aria-hidden="true"
            className="h-[4px] w-[36px] rounded-full"
            style={{ backgroundColor: 'var(--studio-handle)' }}
          />
        </div>

        {/* Sheet Header — Zero wordmark inside Post Studio */}
        <div className="flex shrink-0 items-start justify-between gap-3 px-4 pb-3 pt-1 sm:pt-4">
          <div className="flex min-w-0 items-start gap-2">
            {screen !== 'home' ? (
              <button
                type="button"
                aria-label="Back"
                onClick={() => setScreen(screen === 'comments' ? 'interactions' : 'home')}
                className="-ml-2 inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full transition active:scale-95"
                style={{ color: 'var(--studio-ink)' }}
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            ) : null}
            <div className="min-w-0">
              <h2
                id={titleId}
                className="font-editorial text-[26px] font-semibold leading-[32px] tracking-[-0.02em]"
                style={{ color: 'var(--studio-ink)' }}
              >
                {meta.title}
              </h2>
              <p
                className="mt-0.5 text-[13px] leading-[19px]"
                style={{ color: 'var(--studio-ink-secondary)' }}
              >
                {meta.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Post studio"
            className="-mr-1 inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full"
          >
            <span
              className="inline-flex h-[36px] w-[36px] items-center justify-center rounded-full transition active:scale-95"
              style={{
                backgroundColor: 'var(--studio-tile)',
                color: 'var(--studio-ink)',
              }}
            >
              <X className="h-[18px] w-[18px]" />
            </span>
          </button>
        </div>

        {/* Scrollable Sheet Body */}
        <div className="overscroll-contain-y flex-1 overflow-y-auto px-4 pb-4">
          {screen === 'home' ? (
            <div className="space-y-3">
              {/* 2. Post Preview */}
              <PostPreviewCard post={post} />

              {/* 3. Primary Quick Actions (3-column equal grid) */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setScreen('edit')}
                  className="flex h-[72px] flex-col items-center justify-center gap-1.5 rounded-[14px] border text-[12px] font-medium transition active:scale-[0.98]"
                  style={{
                    backgroundColor: 'var(--studio-card)',
                    borderColor: 'var(--studio-border)',
                    color: 'var(--studio-ink)',
                  }}
                >
                  <Pencil className="h-[22px] w-[22px] stroke-[1.7]" />
                  <span>Edit post</span>
                </button>

                <button
                  type="button"
                  onClick={() => setScreen('insights')}
                  className="flex h-[72px] flex-col items-center justify-center gap-1.5 rounded-[14px] border text-[12px] font-medium transition active:scale-[0.98]"
                  style={{
                    backgroundColor: 'var(--studio-card)',
                    borderColor: 'var(--studio-border)',
                    color: 'var(--studio-ink)',
                  }}
                >
                  <ChartNoAxesColumn className="h-[22px] w-[22px] stroke-[1.7]" />
                  <span>Insights</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleShare()}
                  className="flex h-[72px] flex-col items-center justify-center gap-1.5 rounded-[14px] text-[12px] font-semibold transition active:scale-[0.98]"
                  style={{
                    backgroundColor: 'var(--studio-accent)',
                    color: 'var(--studio-accent-ink)',
                  }}
                >
                  <Share2 className="h-[22px] w-[22px] stroke-[1.9]" />
                  <span>Share</span>
                </button>
              </div>

              {/* 4. Visibility & Audience */}
              <button
                type="button"
                onClick={() => setScreen('visibility')}
                className="flex min-h-[58px] w-full items-center justify-between gap-3 rounded-[14px] border px-3.5 py-2.5 text-left transition active:scale-[0.99]"
                style={{
                  backgroundColor: 'var(--studio-card)',
                  borderColor: 'var(--studio-border)',
                }}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <UsersRound
                    className="h-[22px] w-[22px] shrink-0 stroke-[1.7]"
                    style={{ color: 'var(--studio-ink)' }}
                  />
                  <div className="min-w-0">
                    <div
                      className="text-[14px] font-medium leading-snug"
                      style={{ color: 'var(--studio-ink)' }}
                    >
                      Visibility &amp; audience
                    </div>
                    <div
                      className="text-[12px] leading-snug"
                      style={{ color: 'var(--studio-ink-secondary)' }}
                    >
                      Who can see this post, audience and reach
                    </div>
                  </div>
                </div>
                <ChevronRight
                  className="h-[18px] w-[18px] shrink-0"
                  style={{ color: 'var(--studio-ink-muted)' }}
                />
              </button>

              {/* 5. Interaction Controls */}
              <button
                type="button"
                onClick={() => setScreen('interactions')}
                className="flex min-h-[58px] w-full items-center justify-between gap-3 rounded-[14px] border px-3.5 py-2.5 text-left transition active:scale-[0.99]"
                style={{
                  backgroundColor: 'var(--studio-card)',
                  borderColor: 'var(--studio-border)',
                }}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <MessageCircle
                    className="h-[22px] w-[22px] shrink-0 stroke-[1.7]"
                    style={{ color: 'var(--studio-ink)' }}
                  />
                  <div className="min-w-0">
                    <div
                      className="text-[14px] font-medium leading-snug"
                      style={{ color: 'var(--studio-ink)' }}
                    >
                      Interaction controls
                    </div>
                    <div
                      className="text-[12px] leading-snug"
                      style={{ color: 'var(--studio-ink-secondary)' }}
                    >
                      Comments, likes, shares and reuse
                    </div>
                  </div>
                </div>
                <ChevronRight
                  className="h-[18px] w-[18px] shrink-0"
                  style={{ color: 'var(--studio-ink-muted)' }}
                />
              </button>

              {/* 6. Manage Post (Expandable Card, expanded by default) */}
              <div
                className="rounded-[16px] border p-3"
                style={{
                  backgroundColor: 'var(--studio-card)',
                  borderColor: 'var(--studio-border)',
                }}
              >
                <button
                  type="button"
                  aria-expanded={manageExpanded}
                  onClick={() => setManageExpanded((v) => !v)}
                  className="flex min-h-[40px] w-full items-center justify-between gap-2 text-left"
                >
                  <span className="flex items-center gap-2.5 text-[15px] font-semibold">
                    <Layers className="h-[18px] w-[18px] stroke-[1.8]" />
                    Manage post
                  </span>
                  {manageExpanded ? (
                    <ChevronUp className="h-[18px] w-[18px]" style={{ color: 'var(--studio-ink-muted)' }} />
                  ) : (
                    <ChevronDown className="h-[18px] w-[18px]" style={{ color: 'var(--studio-ink-muted)' }} />
                  )}
                </button>

                {manageExpanded ? (
                  <div className="mt-2.5 grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      disabled={pendingKey === 'archive'}
                      onClick={() => void handleArchiveToggle()}
                      className="flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-[12px] p-2 text-center text-[12px] font-medium transition active:scale-[0.97] disabled:opacity-50"
                      style={{ backgroundColor: 'var(--studio-tile)', color: 'var(--studio-ink)' }}
                    >
                      {isArchived ? (
                        <ArchiveRestore className="h-[22px] w-[22px] stroke-[1.7]" />
                      ) : (
                        <Archive className="h-[22px] w-[22px] stroke-[1.7]" />
                      )}
                      <span>{isArchived ? 'Restore post' : 'Archive'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={pendingKey === 'pin' || isArchived}
                      onClick={() => void handlePinToggle()}
                      className="flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-[12px] p-2 text-center text-[12px] font-medium transition active:scale-[0.97] disabled:opacity-50"
                      style={{ backgroundColor: 'var(--studio-tile)', color: 'var(--studio-ink)' }}
                    >
                      {isPinned ? (
                        <PinOff className="h-[22px] w-[22px] stroke-[1.7]" />
                      ) : (
                        <Pin className="h-[22px] w-[22px] stroke-[1.7]" />
                      )}
                      <span>{isPinned ? 'Unpin' : 'Pin to profile'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setScreen('cover')}
                      className="flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-[12px] p-2 text-center text-[12px] font-medium transition active:scale-[0.97]"
                      style={{ backgroundColor: 'var(--studio-tile)', color: 'var(--studio-ink)' }}
                    >
                      <Crop className="h-[22px] w-[22px] stroke-[1.7]" />
                      <span>Adjust cover</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleSaveToCollection()}
                      className="flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-[12px] p-2 text-center text-[12px] font-medium transition active:scale-[0.97]"
                      style={{ backgroundColor: 'var(--studio-tile)', color: 'var(--studio-ink)' }}
                    >
                      <Bookmark
                        className={`h-[22px] w-[22px] stroke-[1.7] ${
                          post.viewerState.saved ? 'fill-current' : ''
                        }`}
                      />
                      <span>Save to collection</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCopyLink()}
                      className="flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-[12px] p-2 text-center text-[12px] font-medium transition active:scale-[0.97]"
                      style={{ backgroundColor: 'var(--studio-tile)', color: 'var(--studio-ink)' }}
                    >
                      <Link2 className="h-[22px] w-[22px] stroke-[1.7]" />
                      <span>Copy link</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setScreen('qr')}
                      className="flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-[12px] p-2 text-center text-[12px] font-medium transition active:scale-[0.97]"
                      style={{ backgroundColor: 'var(--studio-tile)', color: 'var(--studio-ink)' }}
                    >
                      <QrCode className="h-[22px] w-[22px] stroke-[1.7]" />
                      <span>QR code</span>
                    </button>
                  </div>
                ) : null}
              </div>

              {/* 7. Delete Post (Destructive row separated at bottom) */}
              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-[14px] border px-3.5 text-[14px] font-medium transition active:scale-[0.99]"
                style={{
                  backgroundColor: 'var(--studio-card)',
                  borderColor: 'var(--studio-border)',
                  color: 'var(--studio-danger)',
                }}
              >
                <span className="flex items-center gap-3">
                  <Trash2 className="h-[20px] w-[20px] stroke-[1.8]" />
                  Delete post
                </span>
                <ChevronRight className="h-[18px] w-[18px] opacity-80" />
              </button>
            </div>
          ) : screen === 'interactions' ? (
            <InteractionControlsScreen
              settings={settings}
              pendingKey={pendingKey}
              onToggle={(key, next) => void updateSetting(key, next)}
              onOpenManageComments={() => setScreen('comments')}
            />
          ) : screen === 'visibility' ? (
            <VisibilityAudienceScreen
              settings={settings}
              pendingKey={pendingKey}
              onSelectVisibility={(v) => void updateSetting('visibility', v)}
              onToggleSetting={(key, next) => void updateSetting(key, next)}
            />
          ) : screen === 'edit' ? (
            <EditPostScreen
              post={post}
              saving={pendingKey === 'edit'}
              onSave={(patch) => void handleSaveEdit(patch)}
            />
          ) : screen === 'comments' ? (
            <ManageCommentsScreen postId={post.id} />
          ) : screen === 'cover' ? (
            <AdjustCoverScreen
              post={post}
              settings={settings}
              saving={pendingKey === 'cover'}
              onSave={(patch) => void handleSaveCover(patch)}
            />
          ) : screen === 'insights' ? (
            <Suspense fallback={<div className="shimmer-bg h-48 rounded-[16px]" />}>
              <PostInsightsScreen postId={post.id} />
            </Suspense>
          ) : screen === 'qr' ? (
            <Suspense fallback={<div className="shimmer-bg h-64 rounded-[16px]" />}>
              <PostQRCodeScreen post={post} />
            </Suspense>
          ) : null}
        </div>
      </div>

      <PostDeleteDialog
        open={deleteOpen}
        deleting={deleting}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>,
    document.body,
  );
}
