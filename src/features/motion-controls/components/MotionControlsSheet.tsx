import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ChevronRight,
  CircleCheck,
  CirclePlay,
  EyeOff,
  Flag,
  Info,
  Layers,
  Music2,
  Play,
  Plus,
  Repeat2,
  X,
} from 'lucide-react';
import type { PlaybackSpeed, PostItem, VideoQuality } from '@/contracts';
import { projectXService } from '@/services/projectXService';
import { useAppStore } from '@/stores/appStore';
import { ImproveFeedScreen } from '@/features/feed-controls/screens/ImproveFeedScreen';
import { ReportContentScreen } from '@/features/feed-controls/screens/ReportContentScreen';
import { PlaybackControlsScreen } from '../screens/PlaybackControlsScreen';
import { AudioDetailScreen } from '../screens/AudioDetailScreen';

type MotionSheetScreen = 'main' | 'audio' | 'playback' | 'why' | 'report';

const SUB_TITLES: Record<Exclude<MotionSheetScreen, 'main'>, { title: string; subtitle: string }> = {
  audio: { title: 'Audio details', subtitle: 'Original audio attribution and availability.' },
  playback: { title: 'Playback controls', subtitle: 'Adjust speed, quality, loop and captions.' },
  why: { title: "Why you're seeing this post", subtitle: 'Transparent recommendation source.' },
  report: { title: 'Report', subtitle: 'Report this Motion video, creator, or audio.' },
};

function formatShortDuration(sec: number | null | undefined): string {
  if (!sec) return 'Original audio';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

interface MotionControlsSheetProps {
  open: boolean;
  clip: PostItem;
  speed: PlaybackSpeed;
  loop: boolean;
  quality: VideoQuality;
  showCaptions: boolean;
  hasCaptions: boolean;
  dataSaver: boolean;
  onChangeSpeed: (s: PlaybackSpeed) => void;
  onToggleLoop: (next: boolean) => void;
  onChangeQuality: (q: VideoQuality) => void;
  onToggleCaptions: (next: boolean) => void;
  onToggleDataSaver: (next: boolean) => void;
  onAdvanceNext?: () => void;
  onClose: () => void;
}

export function MotionControlsSheet({
  open,
  clip,
  speed,
  loop,
  quality,
  showCaptions,
  hasCaptions,
  dataSaver,
  onChangeSpeed,
  onToggleLoop,
  onChangeQuality,
  onToggleCaptions,
  onToggleDataSaver,
  onAdvanceNext,
  onClose,
}: MotionControlsSheetProps) {
  const activeUserId = useAppStore((s) => s.activeUserId);
  const pushToast = useAppStore((s) => s.pushToast);
  const queryClient = useQueryClient();

  const titleId = useId();
  const sheetRef = useRef<HTMLDivElement>(null);
  const dragStartY = useRef<number | null>(null);

  const [screen, setScreen] = useState<MotionSheetScreen>('main');
  const [busy, setBusy] = useState<string | null>(null);
  const [refSaved, setRefSaved] = useState(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);

  useEffect(() => {
    if (!open) {
      setScreen('main');
      setDragOffsetY(0);
      return;
    }
    const prevFocused = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    sheetRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (screen !== 'main') setScreen('main');
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      prevFocused?.focus?.();
    };
  }, [open, onClose, screen]);

  const audioQuery = useQuery({
    queryKey: ['motion-audio', activeUserId, clip.id],
    queryFn: () => projectXService.getMotionAudio(activeUserId, clip.id),
    enabled: open,
  });

  if (!open) return null;

  const audio = audioQuery.data;
  const artwork = audio?.artworkUrl ?? clip.media[0]?.posterUrl ?? clip.media[0]?.previewUrl ?? null;
  const audioTitle = audio?.title ?? `Original audio — @${clip.author.username}`;
  const audioDuration = audio?.durationSec ?? clip.media[0]?.durationSec ?? null;
  const canRemix = Boolean(clip.settingsSummary?.reuseEnabled);

  async function handleToggleSavedAudio() {
    if (!activeUserId || !audio) {
      pushToast('info', 'Sign in to save audio.');
      return;
    }
    setBusy('audio');
    const next = !audio.savedByViewer;
    try {
      await projectXService.setSavedAudio(activeUserId, audio.id, next);
      await queryClient.invalidateQueries({ queryKey: ['motion-audio', activeUserId, clip.id] });
      pushToast('success', next ? 'Added to your audio collection.' : 'Removed from My audio.');
    } catch {
      pushToast('error', 'Could not update saved audio.');
    } finally {
      setBusy(null);
    }
  }

  async function handleToggleReference() {
    if (!activeUserId) {
      pushToast('info', 'Sign in to save creative references.');
      return;
    }
    setBusy('ref');
    const next = !refSaved;
    try {
      await projectXService.setCreativeReference(activeUserId, clip.id, next);
      setRefSaved(next);
      pushToast(
        'success',
        next ? 'Added to your creative references.' : 'Removed from creative references.',
      );
    } catch {
      pushToast('error', 'Could not save creative reference.');
    } finally {
      setBusy(null);
    }
  }

  async function handleInterested() {
    if (!activeUserId) {
      pushToast('info', 'Sign in to personalize recommendations.');
      return;
    }
    setBusy('interested');
    try {
      await projectXService.submitRecommendationFeedback(activeUserId, clip.id, 'more_like_this');
      await queryClient.invalidateQueries({ queryKey: ['feed'] });
      await queryClient.invalidateQueries({ queryKey: ['motion'] });
      onClose();
      pushToast('success', "We'll show you more videos like this.", {
        label: 'Undo',
        onClick: () => {
          void projectXService.undoRecommendationFeedback(activeUserId, clip.id).then(() => {
            void queryClient.invalidateQueries({ queryKey: ['feed'] });
            void queryClient.invalidateQueries({ queryKey: ['motion'] });
          });
        },
      });
    } catch {
      pushToast('error', 'Could not save preference.');
    } finally {
      setBusy(null);
    }
  }

  async function handleNotInterested() {
    if (!activeUserId) {
      pushToast('info', 'Sign in to personalize recommendations.');
      return;
    }
    setBusy('not_interested');
    try {
      await projectXService.submitRecommendationFeedback(activeUserId, clip.id, 'not_interested');
      await queryClient.invalidateQueries({ queryKey: ['feed'] });
      await queryClient.invalidateQueries({ queryKey: ['motion'] });
      onClose();
      onAdvanceNext?.();
      pushToast('info', "We'll show you fewer videos like this.", {
        label: 'Undo',
        onClick: () => {
          void projectXService.undoRecommendationFeedback(activeUserId, clip.id).then(() => {
            void queryClient.invalidateQueries({ queryKey: ['feed'] });
            void queryClient.invalidateQueries({ queryKey: ['motion'] });
          });
        },
      });
    } catch {
      pushToast('error', 'Could not record feedback.');
    } finally {
      setBusy(null);
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={screen === 'main' ? undefined : titleId}
        aria-label={screen === 'main' ? 'Motion controls' : undefined}
        tabIndex={-1}
        className="safe-bottom flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-[28px] border shadow-2xl outline-none transition-transform duration-200 ease-out sm:max-w-[460px] sm:rounded-[24px]"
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

        {/* Sub-screen Header (Primary sheet omits large title & wordmark) */}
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
                  {SUB_TITLES[screen].title}
                </h2>
                <p className="mt-0.5 text-[12px]" style={{ color: 'var(--studio-ink-secondary)' }}>
                  {SUB_TITLES[screen].subtitle}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Motion controls"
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
            <div className="space-y-3.5">
              {/* 2. Audio Discovery Card */}
              <button
                type="button"
                onClick={() => setScreen('audio')}
                className="flex min-h-[64px] w-full items-center justify-between gap-3 rounded-[16px] border p-2 text-left transition active:scale-[0.99]"
                style={{
                  backgroundColor: 'var(--studio-card)',
                  borderColor: 'var(--studio-border)',
                }}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className="relative h-[52px] w-[52px] shrink-0 overflow-hidden rounded-[12px]"
                    style={{ backgroundColor: 'var(--studio-tile)' }}
                  >
                    {artwork ? (
                      <img src={artwork} alt={audioTitle} className="h-full w-full object-cover" />
                    ) : (
                      <Music2 className="m-auto h-5 w-5" style={{ color: 'var(--studio-ink-muted)' }} />
                    )}
                    <span
                      aria-hidden="true"
                      className="absolute bottom-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-black/70 text-white"
                    >
                      <Play className="h-2.5 w-2.5 fill-current" />
                    </span>
                  </div>
                  <div className="min-w-0">
                    <div
                      className="truncate text-[16px] font-semibold leading-snug"
                      style={{ color: 'var(--studio-ink)' }}
                    >
                      {audioTitle}
                    </div>
                    <div
                      className="truncate text-[12px]"
                      style={{ color: 'var(--studio-ink-secondary)' }}
                    >
                      {clip.author.displayName} · {formatShortDuration(audioDuration)}
                    </div>
                  </div>
                </div>
                <ChevronRight
                  className="mr-1 h-[18px] w-[18px] shrink-0"
                  style={{ color: 'var(--studio-ink-muted)' }}
                />
              </button>

              {/* 3. Three-Column Creator Action Grid: Remix | Use as reference | Add to my audio */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={!canRemix}
                  onClick={() =>
                    pushToast(
                      'info',
                      canRemix
                        ? 'Reuse is enabled — open Create to record a Motion remix.'
                        : 'Creator has disabled Motion reuse.',
                    )
                  }
                  aria-label={canRemix ? 'Remix in Motion' : 'Remix unavailable — disabled by creator'}
                  className="flex h-[80px] flex-col items-center justify-center gap-2 rounded-[16px] px-2 text-[12px] font-medium transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--fc-share-bg)',
                    color: 'var(--fc-share-ink)',
                  }}
                >
                  <Repeat2 className="h-[26px] w-[26px] stroke-[1.8]" />
                  <span>Remix</span>
                </button>

                <button
                  type="button"
                  disabled={busy === 'ref'}
                  onClick={() => void handleToggleReference()}
                  aria-pressed={refSaved}
                  className="flex h-[80px] flex-col items-center justify-center gap-2 rounded-[16px] border px-2 text-[12px] font-medium transition active:scale-[0.97] disabled:opacity-60"
                  style={{
                    backgroundColor: 'var(--studio-tile)',
                    borderColor: 'var(--studio-border)',
                    color: 'var(--studio-ink)',
                  }}
                >
                  <Layers className="h-[25px] w-[25px] stroke-[1.75]" />
                  <span className="text-center leading-tight">
                    {refSaved ? 'Referenced' : 'Use as reference'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={busy === 'audio'}
                  onClick={() => void handleToggleSavedAudio()}
                  aria-pressed={Boolean(audio?.savedByViewer)}
                  className="flex h-[80px] flex-col items-center justify-center gap-2 rounded-[16px] border px-2 text-[12px] font-medium transition active:scale-[0.97] disabled:opacity-60"
                  style={{
                    backgroundColor: 'var(--studio-tile)',
                    borderColor: 'var(--studio-border)',
                    color: 'var(--studio-ink)',
                  }}
                >
                  <span className="relative inline-flex">
                    <Music2 className="h-[25px] w-[25px] stroke-[1.75]" />
                    <Plus className="absolute -right-2 -top-1 h-3.5 w-3.5 stroke-[2.5]" />
                  </span>
                  <span className="text-center leading-tight">
                    {audio?.savedByViewer ? 'In my audio' : 'Add to my audio'}
                  </span>
                </button>
              </div>

              {/* 4. Grouped Control Card (Exact order: Playback controls, Why you're seeing this post, Interested, Not interested) */}
              <div
                className="overflow-hidden rounded-[20px] border px-3.5 py-1"
                style={{
                  backgroundColor: 'var(--studio-card)',
                  borderColor: 'var(--studio-border)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setScreen('playback')}
                  className="flex min-h-[64px] w-full items-center justify-between gap-3 py-2 text-left transition active:opacity-80"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <CirclePlay
                      className="h-[23px] w-[23px] shrink-0 stroke-[1.75]"
                      style={{ color: 'var(--studio-ink)' }}
                    />
                    <div className="min-w-0">
                      <div className="text-[15px] font-medium">Playback controls</div>
                      <div className="text-[12px]" style={{ color: 'var(--studio-ink-secondary)' }}>
                        Speed, loop and quality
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
                  onClick={() => setScreen('why')}
                  className="flex min-h-[64px] w-full items-center justify-between gap-3 py-2 text-left transition active:opacity-80"
                  style={{ borderTop: '1px solid var(--studio-divider)' }}
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <Info
                      className="h-[23px] w-[23px] shrink-0 stroke-[1.75]"
                      style={{ color: 'var(--studio-ink)' }}
                    />
                    <div className="min-w-0">
                      <div className="text-[15px] font-medium">Why you&apos;re seeing this post</div>
                      <div className="text-[12px]" style={{ color: 'var(--studio-ink-secondary)' }}>
                        Learn how this appears in your feed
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
                  disabled={busy === 'interested'}
                  onClick={() => void handleInterested()}
                  className="flex min-h-[64px] w-full items-center justify-between gap-3 py-2 text-left transition active:opacity-80 disabled:opacity-60"
                  style={{ borderTop: '1px solid var(--studio-divider)' }}
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <CircleCheck
                      className="h-[23px] w-[23px] shrink-0 stroke-[1.75]"
                      style={{ color: 'var(--studio-ink)' }}
                    />
                    <div className="min-w-0">
                      <div className="text-[15px] font-medium">Interested</div>
                      <div className="text-[12px]" style={{ color: 'var(--studio-ink-secondary)' }}>
                        See more posts like this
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
                  disabled={busy === 'not_interested'}
                  onClick={() => void handleNotInterested()}
                  className="flex min-h-[64px] w-full items-center justify-between gap-3 py-2 text-left transition active:opacity-80 disabled:opacity-60"
                  style={{ borderTop: '1px solid var(--studio-divider)' }}
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <EyeOff
                      className="h-[23px] w-[23px] shrink-0 stroke-[1.75]"
                      style={{ color: 'var(--studio-ink)' }}
                    />
                    <div className="min-w-0">
                      <div className="text-[15px] font-medium">Not interested</div>
                      <div className="text-[12px]" style={{ color: 'var(--studio-ink-secondary)' }}>
                        See fewer posts like this
                      </div>
                    </div>
                  </div>
                  <ChevronRight
                    className="h-[18px] w-[18px] shrink-0"
                    style={{ color: 'var(--studio-ink-muted)' }}
                  />
                </button>
              </div>

              {/* 5. Separate Report Card */}
              <button
                type="button"
                onClick={() => setScreen('report')}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 rounded-[16px] border px-3.5 text-left transition active:scale-[0.99]"
                style={{
                  backgroundColor: 'var(--studio-card)',
                  borderColor: 'var(--studio-border)',
                }}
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
                    <div className="text-[12px]" style={{ color: 'var(--studio-ink-secondary)' }}>
                      Report this post or audio
                    </div>
                  </div>
                </div>
                <ChevronRight
                  className="h-[18px] w-[18px] shrink-0"
                  style={{ color: 'var(--studio-ink-muted)' }}
                />
              </button>
            </div>
          ) : screen === 'audio' ? (
            <AudioDetailScreen
              audio={audio}
              saving={busy === 'audio'}
              onToggleSave={() => void handleToggleSavedAudio()}
            />
          ) : screen === 'playback' ? (
            <PlaybackControlsScreen
              speed={speed}
              loop={loop}
              quality={quality}
              showCaptions={showCaptions}
              hasCaptions={hasCaptions}
              dataSaver={dataSaver}
              onChangeSpeed={onChangeSpeed}
              onToggleLoop={onToggleLoop}
              onChangeQuality={onChangeQuality}
              onToggleCaptions={onToggleCaptions}
              onToggleDataSaver={onToggleDataSaver}
            />
          ) : screen === 'why' ? (
            <ImproveFeedScreen post={clip} onClose={onClose} />
          ) : screen === 'report' ? (
            <ReportContentScreen
              post={clip}
              onHide={() => void handleNotInterested()}
              onMuteClick={() => {
                if (activeUserId) {
                  void projectXService.setMuteWithScope(activeUserId, clip.author.id, 'motion').then(() => {
                    pushToast('info', `Muted Motion videos from @${clip.author.username}.`);
                    void queryClient.invalidateQueries({ queryKey: ['motion'] });
                  });
                }
              }}
              onBlockClick={() => {
                if (activeUserId) {
                  void projectXService.setBlocked(activeUserId, clip.author.id, true).then(() => {
                    pushToast('info', `Blocked @${clip.author.username}.`);
                    void queryClient.invalidateQueries();
                    onClose();
                  });
                }
              }}
              onClose={onClose}
            />
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}
