import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Bookmark,
  ChevronRight,
  Download,
  EyeOff,
  Flag,
  Repeat2,
  Share2,
  SlidersHorizontal,
  UserRoundX,
  VolumeX,
  X,
} from 'lucide-react';
import type { MuteScope, PostItem } from '@/contracts';
import { projectXService } from '@/services/projectXService';
import { useAppStore } from '@/stores/appStore';
import { BlockConfirmationDialog } from './BlockConfirmationDialog';
import { ImproveFeedScreen } from '../screens/ImproveFeedScreen';
import { MuteCreatorScreen } from '../screens/MuteCreatorScreen';
import { ReportContentScreen } from '../screens/ReportContentScreen';

type ControlScreen = 'main' | 'improve' | 'mute' | 'report';

const SUB_META: Record<Exclude<ControlScreen, 'main'>, { title: string; subtitle: string }> = {
  improve: {
    title: 'Improve your feed',
    subtitle: 'Your feed should reflect what matters to you.',
  },
  mute: {
    title: 'Mute creator',
    subtitle: 'Choose what you want to hide from this account.',
  },
  report: {
    title: 'Report',
    subtitle: 'Help keep STYLIQ safe and respectful.',
  },
};

interface FeedControlsSheetProps {
  open: boolean;
  post: PostItem;
  onClose: () => void;
  onPostSavedChange?: (saved: boolean) => void;
}

export function FeedControlsSheet({
  open,
  post,
  onClose,
  onPostSavedChange,
}: FeedControlsSheetProps) {
  const activeUserId = useAppStore((s) => s.activeUserId);
  const pushToast = useAppStore((s) => s.pushToast);
  const queryClient = useQueryClient();

  const titleId = useId();
  const sheetRef = useRef<HTMLDivElement>(null);
  const dragStartY = useRef<number | null>(null);

  const [screen, setScreen] = useState<ControlScreen>('main');
  const [saved, setSaved] = useState(post.viewerState.saved);
  const [busy, setBusy] = useState<string | null>(null);
  const [blockOpen, setBlockOpen] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);

  useEffect(() => {
    setSaved(post.viewerState.saved);
  }, [post.viewerState.saved]);

  useEffect(() => {
    if (!open) {
      setScreen('main');
      setBlockOpen(false);
      setDragOffsetY(0);
      return;
    }
    const prevFocused = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    sheetRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (blockOpen) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        if (screen !== 'main') {
          setScreen('main');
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
  }, [open, onClose, screen, blockOpen]);

  if (!open) return null;

  const canRemix = Boolean(post.settingsSummary?.reuseEnabled);
  const canDownload = post.visibility === 'public' || post.author.id === activeUserId;
  const canonicalUrl =
    post.kind === 'motion'
      ? `${window.location.origin}/motion#${post.id}`
      : `${window.location.origin}/u/${post.author.username}#${post.id}`;

  async function refreshFeeds() {
    await queryClient.invalidateQueries({ queryKey: ['feed'] });
    await queryClient.invalidateQueries({ queryKey: ['motion'] });
    await queryClient.invalidateQueries({ queryKey: ['explore'] });
    await queryClient.invalidateQueries({ queryKey: ['profile'] });
  }

  async function handleSave() {
    if (busy) return;
    const prev = saved;
    setSaved(!prev);
    setBusy('save');
    try {
      await projectXService.toggleSave(post.id);
      onPostSavedChange?.(!prev);
      await refreshFeeds();
      pushToast('success', !prev ? 'Saved to your collection.' : 'Removed from saved.');
    } catch {
      setSaved(prev);
      pushToast('error', 'Could not update saved state.');
    } finally {
      setBusy(null);
    }
  }

  async function handleDownload() {
    if (!canDownload) {
      pushToast('info', 'Downloads are restricted for this post.');
      return;
    }
    setBusy('download');
    try {
      const auth = await projectXService.authorizeDownload(activeUserId, post.id);
      const a = document.createElement('a');
      a.href = auth.mediaUrl;
      a.download = `styliq-${post.id}`;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
      pushToast('success', 'Download authorized.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Download unavailable.');
    } finally {
      setBusy(null);
    }
  }

  async function handleShare() {
    try {
      if (navigator.share) {
        await navigator.share({ title: `@${post.author.username}`, url: canonicalUrl });
        await projectXService.incrementShare(post.id);
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(canonicalUrl);
        await projectXService.incrementShare(post.id);
        pushToast('success', 'Post link copied.');
      }
      await refreshFeeds();
    } catch {
      // Cancelled by user — never report false share completion
    }
  }

  async function handleNotInterested() {
    if (!activeUserId) {
      pushToast('info', 'Sign in to personalize your feed.');
      return;
    }
    setBusy('not_interested');
    try {
      await projectXService.submitRecommendationFeedback(activeUserId, post.id, 'not_interested');
      await refreshFeeds();
      onClose();
      pushToast('info', "We'll show you fewer posts like this.", {
        label: 'Undo',
        onClick: () => {
          void projectXService.undoRecommendationFeedback(activeUserId, post.id).then(refreshFeeds);
        },
      });
    } catch {
      pushToast('error', 'Could not record feedback.');
    } finally {
      setBusy(null);
    }
  }

  async function handleMute(scope: MuteScope) {
    if (!activeUserId) return;
    setBusy('mute');
    try {
      await projectXService.setMuteWithScope(activeUserId, post.author.id, scope);
      await refreshFeeds();
      onClose();
      pushToast('info', `Muted @${post.author.username}.`, {
        label: 'Undo',
        onClick: () => {
          void projectXService.unmuteUser(activeUserId, post.author.id).then(refreshFeeds);
        },
      });
    } catch {
      pushToast('error', 'Could not mute account.');
    } finally {
      setBusy(null);
    }
  }

  async function handleConfirmBlock() {
    if (!activeUserId) return;
    setBlocking(true);
    try {
      await projectXService.setBlocked(activeUserId, post.author.id, true);
      await refreshFeeds();
      setBlockOpen(false);
      onClose();
      pushToast('info', `Blocked @${post.author.username}.`);
    } catch {
      pushToast('error', 'Could not block account.');
    } finally {
      setBlocking(false);
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !blocking) onClose();
      }}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={screen === 'main' ? undefined : titleId}
        aria-label={screen === 'main' ? 'Feed controls' : undefined}
        tabIndex={-1}
        className="safe-bottom flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-[28px] border shadow-2xl outline-none transition-transform duration-200 ease-out sm:max-w-[440px] sm:rounded-[24px]"
        style={{
          backgroundColor: 'var(--studio-sheet)',
          borderColor: 'var(--studio-border)',
          color: 'var(--studio-ink)',
          transform: dragOffsetY > 0 ? `translateY(${dragOffsetY}px)` : undefined,
        }}
      >
        {/* Drag Handle */}
        <div
          className="flex shrink-0 cursor-grab justify-center pb-[16px] pt-[10px] sm:pb-[12px]"
          onTouchStart={(e) => {
            dragStartY.current = e.touches[0]?.clientY ?? null;
          }}
          onTouchMove={(e) => {
            if (dragStartY.current === null) return;
            const delta = (e.touches[0]?.clientY ?? 0) - dragStartY.current;
            if (delta > 0) setDragOffsetY(delta);
          }}
          onTouchEnd={() => {
            if (dragOffsetY > 85) onClose();
            else setDragOffsetY(0);
            dragStartY.current = null;
          }}
        >
          <span
            aria-hidden="true"
            className="h-[4px] w-[36px] rounded-full"
            style={{ backgroundColor: 'var(--studio-handle)' }}
          />
        </div>

        {/* Secondary Screen Header (primary sheet intentionally omits large title/wordmark) */}
        {screen !== 'main' ? (
          <div className="flex shrink-0 items-start justify-between gap-2 px-4 pb-3">
            <div className="flex min-w-0 items-start gap-2">
              <button
                type="button"
                aria-label="Back"
                onClick={() => setScreen('main')}
                className="-ml-2 inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full"
                style={{ color: 'var(--studio-ink)' }}
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h2
                  id={titleId}
                  className="text-[22px] font-semibold leading-tight"
                  style={{ color: 'var(--studio-ink)' }}
                >
                  {SUB_META[screen].title}
                </h2>
                <p
                  className="mt-0.5 text-[12px]"
                  style={{ color: 'var(--studio-ink-secondary)' }}
                >
                  {SUB_META[screen].subtitle}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Feed controls"
              className="-mr-1 inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full"
            >
              <span
                className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-full"
                style={{ backgroundColor: 'var(--studio-tile)', color: 'var(--studio-ink)' }}
              >
                <X className="h-[18px] w-[18px]" />
              </span>
            </button>
          </div>
        ) : null}

        <div className="overscroll-contain-y flex-1 overflow-y-auto px-4 pb-4">
          {screen === 'main' ? (
            <div className="space-y-3">
              {/* 4-column Quick Actions: Save | Remix | Download | Share */}
              <div className="grid grid-cols-4 gap-2">
                <button
                  type="button"
                  disabled={busy === 'save'}
                  onClick={() => void handleSave()}
                  aria-pressed={saved}
                  className="flex h-[68px] flex-col items-center justify-center gap-1.5 rounded-[16px] border text-[12px] font-medium transition active:scale-[0.97] disabled:opacity-60"
                  style={{
                    backgroundColor: 'var(--studio-tile)',
                    borderColor: 'var(--studio-border)',
                    color: 'var(--studio-ink)',
                  }}
                >
                  <Bookmark
                    className={`h-[22px] w-[22px] stroke-[1.75] ${saved ? 'fill-current' : ''}`}
                  />
                  <span>{saved ? 'Saved' : 'Save'}</span>
                </button>

                <button
                  type="button"
                  disabled={!canRemix}
                  onClick={() =>
                    pushToast('info', 'Creator has disabled Motion reuse for this post.')
                  }
                  aria-label={canRemix ? 'Remix in Motion' : 'Remix unavailable — disabled by creator'}
                  title={canRemix ? 'Remix in Motion' : 'Disabled by creator'}
                  className="flex h-[68px] flex-col items-center justify-center gap-1.5 rounded-[16px] border text-[12px] font-medium transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45"
                  style={{
                    backgroundColor: 'var(--studio-tile)',
                    borderColor: 'var(--studio-border)',
                    color: 'var(--studio-ink)',
                  }}
                >
                  <Repeat2 className="h-[22px] w-[22px] stroke-[1.75]" />
                  <span>Remix</span>
                </button>

                <button
                  type="button"
                  disabled={!canDownload || busy === 'download'}
                  onClick={() => void handleDownload()}
                  aria-label={canDownload ? 'Download media' : 'Download restricted'}
                  className="flex h-[68px] flex-col items-center justify-center gap-1.5 rounded-[16px] border text-[12px] font-medium transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45"
                  style={{
                    backgroundColor: 'var(--studio-tile)',
                    borderColor: 'var(--studio-border)',
                    color: 'var(--studio-ink)',
                  }}
                >
                  <Download className="h-[22px] w-[22px] stroke-[1.75]" />
                  <span>Download</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleShare()}
                  className="flex h-[68px] flex-col items-center justify-center gap-1.5 rounded-[16px] text-[12px] font-semibold transition active:scale-[0.97]"
                  style={{
                    backgroundColor: 'var(--fc-share-bg)',
                    color: 'var(--fc-share-ink)',
                  }}
                >
                  <Share2 className="h-[22px] w-[22px] stroke-[1.9]" />
                  <span>Share</span>
                </button>
              </div>

              {/* Grouped Feed & Safety Card (Exact order: Not interested, Improve your feed, Mute, Block, Report) */}
              <div
                className="overflow-hidden rounded-[20px] border px-3.5 py-1"
                style={{
                  backgroundColor: 'var(--studio-card)',
                  borderColor: 'var(--studio-border)',
                }}
              >
                <button
                  type="button"
                  disabled={busy === 'not_interested'}
                  onClick={() => void handleNotInterested()}
                  className="flex min-h-[60px] w-full items-center justify-between gap-3 py-2 text-left transition active:opacity-80 disabled:opacity-60"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <EyeOff
                      className="h-[22px] w-[22px] shrink-0 stroke-[1.75]"
                      style={{ color: 'var(--studio-ink)' }}
                    />
                    <div className="min-w-0">
                      <div className="text-[15px] font-medium" style={{ color: 'var(--studio-ink)' }}>
                        Not interested
                      </div>
                      <div
                        className="text-[12px]"
                        style={{ color: 'var(--studio-ink-secondary)' }}
                      >
                        See fewer posts like this.
                      </div>
                    </div>
                  </div>
                  <ChevronRight
                    className="h-[18px] w-[18px] shrink-0"
                    style={{ color: 'var(--studio-ink-muted)' }}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => setScreen('improve')}
                  className="flex min-h-[60px] w-full items-center justify-between gap-3 py-2 text-left transition active:opacity-80"
                  style={{ borderTop: '1px solid var(--studio-divider)' }}
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <SlidersHorizontal
                      className="h-[22px] w-[22px] shrink-0 stroke-[1.75]"
                      style={{ color: 'var(--studio-ink)' }}
                    />
                    <div className="min-w-0">
                      <div className="text-[15px] font-medium" style={{ color: 'var(--studio-ink)' }}>
                        Improve your feed
                      </div>
                      <div
                        className="text-[12px]"
                        style={{ color: 'var(--studio-ink-secondary)' }}
                      >
                        Choose topics and content you want to see.
                      </div>
                    </div>
                  </div>
                  <ChevronRight
                    className="h-[18px] w-[18px] shrink-0"
                    style={{ color: 'var(--studio-ink-muted)' }}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => setScreen('mute')}
                  className="flex min-h-[60px] w-full items-center justify-between gap-3 py-2 text-left transition active:opacity-80"
                  style={{ borderTop: '1px solid var(--studio-divider)' }}
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <VolumeX
                      className="h-[22px] w-[22px] shrink-0 stroke-[1.75]"
                      style={{ color: 'var(--studio-ink)' }}
                    />
                    <div className="min-w-0">
                      <div className="text-[15px] font-medium" style={{ color: 'var(--studio-ink)' }}>
                        Mute
                      </div>
                      <div
                        className="text-[12px]"
                        style={{ color: 'var(--studio-ink-secondary)' }}
                      >
                        Stop seeing posts from this creator.
                      </div>
                    </div>
                  </div>
                  <ChevronRight
                    className="h-[18px] w-[18px] shrink-0"
                    style={{ color: 'var(--studio-ink-muted)' }}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => setBlockOpen(true)}
                  className="flex min-h-[60px] w-full items-center justify-between gap-3 py-2 text-left transition active:opacity-80"
                  style={{ borderTop: '1px solid var(--studio-divider)' }}
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <UserRoundX
                      className="h-[22px] w-[22px] shrink-0 stroke-[1.75]"
                      style={{ color: 'var(--studio-ink)' }}
                    />
                    <div className="min-w-0">
                      <div className="text-[15px] font-medium" style={{ color: 'var(--studio-ink)' }}>
                        Block
                      </div>
                      <div
                        className="text-[12px]"
                        style={{ color: 'var(--studio-ink-secondary)' }}
                      >
                        Limit contact and visibility with this creator.
                      </div>
                    </div>
                  </div>
                  <ChevronRight
                    className="h-[18px] w-[18px] shrink-0"
                    style={{ color: 'var(--studio-ink-muted)' }}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => setScreen('report')}
                  className="flex min-h-[60px] w-full items-center justify-between gap-3 py-2 text-left transition active:opacity-80"
                  style={{ borderTop: '1px solid var(--studio-divider)' }}
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <Flag
                      className="h-[22px] w-[22px] shrink-0 stroke-[1.8]"
                      style={{ color: 'var(--studio-danger)' }}
                    />
                    <div className="min-w-0">
                      <div
                        className="text-[15px] font-medium"
                        style={{ color: 'var(--studio-danger)' }}
                      >
                        Report
                      </div>
                      <div
                        className="text-[12px]"
                        style={{ color: 'var(--studio-ink-secondary)' }}
                      >
                        Report this post or account.
                      </div>
                    </div>
                  </div>
                  <ChevronRight
                    className="h-[18px] w-[18px] shrink-0"
                    style={{ color: 'var(--studio-ink-muted)' }}
                  />
                </button>
              </div>
            </div>
          ) : screen === 'improve' ? (
            <ImproveFeedScreen post={post} onClose={onClose} />
          ) : screen === 'mute' ? (
            <MuteCreatorScreen
              username={post.author.username}
              submitting={busy === 'mute'}
              onMute={(scope) => void handleMute(scope)}
            />
          ) : screen === 'report' ? (
            <ReportContentScreen
              post={post}
              onHide={() => void handleNotInterested()}
              onMuteClick={() => setScreen('mute')}
              onBlockClick={() => setBlockOpen(true)}
              onClose={onClose}
            />
          ) : null}
        </div>
      </div>

      <BlockConfirmationDialog
        open={blockOpen}
        username={post.author.username}
        blocking={blocking}
        onCancel={() => setBlockOpen(false)}
        onConfirm={() => void handleConfirmBlock()}
      />
    </div>,
    document.body,
  );
}
