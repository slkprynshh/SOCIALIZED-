import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Captions,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Flag,
  Pause,
  Play,
  Search,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import type { PlaybackSpeed, PostItem, VideoQuality } from '@/contracts';
import { formatDuration } from '@/lib/format';
import { projectXService } from '@/services/projectXService';
import { useAppStore } from '@/stores/appStore';
import { Button } from '@/components/ui/Primitives';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { EmptyState, ErrorState } from '@/components/feedback/FeedbackStates';
import { ReportModal } from '@/features/safety/ReportModal';
import { PostStudioSheet } from '@/features/post-studio/components/PostStudioSheet';
import { MotionControlsSheet } from '@/features/motion-controls/components/MotionControlsSheet';
import { MotionActionRail } from './MotionActionRail';
import { CreatorInformation } from './CreatorInformation';

export function MotionPage() {
  const activeUserId = useAppStore((s) => s.activeUserId);
  const dataSaver = useAppStore((s) => s.dataSaver);
  const setDataSaver = useAppStore((s) => s.setDataSaver);
  const pushToast = useAppStore((s) => s.pushToast);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(!dataSaver);
  const [isMuted, setIsMuted] = useState(true);
  const [showCaptions, setShowCaptions] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>(1);
  const [loopEnabled, setLoopEnabled] = useState(true);
  const [videoQuality, setVideoQuality] = useState<VideoQuality>('auto');
  const [progressSec, setProgressSec] = useState(0);
  const [isBuffering, setIsBuffering] = useState(false);
  const [posterLoaded, setPosterLoaded] = useState(false);
  const [playbackError, setPlaybackError] = useState(false);
  const [heartPulse, setHeartPulse] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [reportTarget, setReportTarget] = useState<PostItem | null>(null);
  const [followingMap, setFollowingMap] = useState<Record<string, boolean>>({});
  const wasPlayingBeforeStudio = useRef(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const hlsInstanceRef = useRef<{ destroy: () => void } | null>(null);

  const motionQuery = useQuery({
    queryKey: ['motion', activeUserId],
    queryFn: ({ signal }) => projectXService.getMotionFeed(activeUserId, signal),
  });

  const clips = motionQuery.data ?? [];
  const activeClip = clips[activeIndex] ?? null;
  const activeMedia = activeClip?.media[0] ?? null;
  const totalSec = activeMedia?.durationSec ?? 25;

  const commentsQuery = useQuery({
    queryKey: ['comments', activeClip?.id],
    queryFn: ({ signal }) => projectXService.getComments(activeClip!.id, signal),
    enabled: Boolean(commentsOpen && activeClip),
  });

  const goToClip = useCallback(
    (nextIndex: number) => {
      if (nextIndex < 0 || nextIndex >= clips.length) return;
      setActiveIndex(nextIndex);
    },
    [clips.length],
  );

  // Keyboard navigation (accessible alternative to swipe gestures)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (moreOpen || commentsOpen || reportTarget) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        goToClip(activeIndex + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        goToClip(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, goToClip, moreOpen, commentsOpen, reportTarget]);

  // Pause automatically when app/tab enters background
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        setIsPlaying(false);
        videoRef.current?.pause();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Pause video immediately when stage leaves the viewport
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) {
          setIsPlaying(false);
          videoRef.current?.pause();
        }
      },
      { threshold: 0.2 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Adaptive HLS attachment & resource cleanup
  useEffect(() => {
    setProgressSec(0);
    setPlaybackError(false);
    setIsPlaying(!dataSaver);

    const videoEl = videoRef.current;
    const hlsUrl = activeMedia?.hlsUrl;
    if (!videoEl || !hlsUrl) {
      return () => {
        hlsInstanceRef.current?.destroy();
        hlsInstanceRef.current = null;
      };
    }

    let cancelled = false;
    async function setupHls() {
      try {
        if (videoEl!.canPlayType('application/vnd.apple.mpegurl')) {
          videoEl!.src = hlsUrl!;
        } else {
          const { default: Hls } = await import('hls.js');
          if (cancelled || !Hls.isSupported()) return;
          const hls = new Hls({
            capLevelToPlayerSize: true,
            maxBufferLength: dataSaver ? 6 : 15,
          });
          hls.loadSource(hlsUrl!);
          hls.attachMedia(videoEl!);
          hls.on(Hls.Events.ERROR, (_evt, data) => {
            if (data.fatal) setPlaybackError(true);
          });
          hlsInstanceRef.current = hls;
        }
      } catch {
        if (!cancelled) setPlaybackError(true);
      }
    }
    void setupHls();

    return () => {
      cancelled = true;
      hlsInstanceRef.current?.destroy();
      hlsInstanceRef.current = null;
      if (videoEl) {
        videoEl.pause();
        videoEl.removeAttribute('src');
        videoEl.load();
      }
    };
  }, [activeClip?.id, activeMedia?.hlsUrl, dataSaver]);

  // Apply playback speed and loop to active HTML5 video element
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackSpeed;
      videoRef.current.loop = loopEnabled;
    }
  }, [playbackSpeed, loopEnabled, activeClip?.id]);

  // Lightweight playback clock for poster-backed mock clips
  useEffect(() => {
    if (!activeClip || !isPlaying || activeMedia?.hlsUrl) return;
    const interval = window.setInterval(() => {
      setProgressSec((prev) => {
        const next = prev + playbackSpeed;
        if (next > totalSec) {
          return loopEnabled ? 0 : totalSec;
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeClip, isPlaying, activeMedia?.hlsUrl, totalSec, playbackSpeed, loopEnabled]);

  async function handleLike(post: PostItem) {
    if (!post.viewerState.liked) {
      setHeartPulse(true);
      window.setTimeout(() => setHeartPulse(false), 240);
    }
    await projectXService.toggleLike(post.id);
    await queryClient.invalidateQueries({ queryKey: ['motion'] });
  }

  async function handleSave(postId: string) {
    await projectXService.toggleSave(postId);
    pushToast('info', 'Saved clip updated');
    await queryClient.invalidateQueries({ queryKey: ['motion'] });
  }

  async function handleShare(clip: PostItem) {
    await projectXService.incrementShare(clip.id);
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(`${window.location.origin}/motion#${clip.id}`);
    }
    pushToast('success', 'Motion link copied');
    await queryClient.invalidateQueries({ queryKey: ['motion'] });
  }

  async function handleToggleFollow(authorId: string) {
    if (!activeUserId) {
      navigate('/auth');
      return;
    }
    const rel = await projectXService.toggleFollow(activeUserId, authorId);
    setFollowingMap((prev) => ({ ...prev, [authorId]: rel.isFollowing }));
    await queryClient.invalidateQueries({ queryKey: ['feed'] });
    await queryClient.invalidateQueries({ queryKey: ['profile'] });
  }

  async function handleAddComment(e: React.FormEvent) {
    e.preventDefault();
    if (!activeUserId || !activeClip || !commentText.trim()) return;
    await projectXService.addComment(activeUserId, activeClip.id, commentText);
    setCommentText('');
    await queryClient.invalidateQueries({ queryKey: ['comments', activeClip.id] });
    await queryClient.invalidateQueries({ queryKey: ['motion'] });
  }

  if (motionQuery.isLoading) {
    return (
      <div className="h-dvh animate-pulse bg-[var(--bg-card)] md:h-[calc(100dvh-2rem)] md:rounded-[24px]" />
    );
  }

  if (motionQuery.isError) {
    return (
      <div className="p-4">
        <ErrorState
          title="Could not load Motion"
          message="Please retry when your connection stabilizes."
          onRetry={() => motionQuery.refetch()}
        />
      </div>
    );
  }

  if (!activeClip || !activeMedia) {
    return (
      <div className="p-4">
        <EmptyState
          title="No Motion clips available"
          description="Follow creators or upload a short video in Create."
          action={
            <Link to="/create">
              <Button>Create a Motion clip</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const progressPct = Math.min(100, Math.round((progressSec / Math.max(1, totalSec)) * 100));
  const isFollowingAuthor = followingMap[activeClip.author.id] ?? false;

  const isLandscape = (activeMedia?.aspectRatio ?? 0.5625) > 1.2;

  return (
    <div className="relative flex flex-col items-center">
      <h1 className="sr-only">Motion</h1>

      {/* Full-Screen Vertical Cinematic Stage */}
      <div
        ref={stageRef}
        className="vertical-card-touch relative h-dvh w-full overflow-hidden bg-[#050505] text-white md:h-[calc(100dvh-3rem)] md:rounded-2xl md:border md:border-[var(--border-subtle)] md:shadow-[var(--shadow-md)]"
      >
        {/* Loading Shimmer Behind Media (never blank frames) */}
        {!posterLoaded ? (
          <div aria-hidden="true" className="shimmer-bg absolute inset-0 opacity-25" />
        ) : null}

        {/* Video or Poster Media (orientation-aware fit) */}
        {activeMedia.hlsUrl ? (
          <video
            ref={videoRef}
            poster={activeMedia.posterUrl ?? activeMedia.previewUrl}
            muted={isMuted}
            playsInline
            loop={loopEnabled}
            preload={dataSaver ? 'metadata' : 'auto'}
            onWaiting={() => setIsBuffering(true)}
            onCanPlay={() => {
              setIsBuffering(false);
              setPosterLoaded(true);
            }}
            onPlaying={() => setIsBuffering(false)}
            className={`absolute inset-0 h-full w-full ${
              isLandscape ? 'bg-black object-contain' : 'object-cover object-top'
            }`}
          />
        ) : (
          <img
            src={activeMedia.posterUrl ?? activeMedia.previewUrl}
            alt={activeMedia.altText || activeClip.caption}
            decoding="async"
            fetchPriority="high"
            onLoad={() => setPosterLoaded(true)}
            className={`absolute inset-0 h-full w-full ${
              isLandscape ? 'bg-black object-contain' : 'object-cover object-top'
            }`}
          />
        )}

        {/* Scrim-Protected Top & Bottom Readability Gradients */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/80 via-black/30 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-72 bg-gradient-to-t from-black/90 via-black/45 to-transparent"
        />

        {/* Top Circular Controls (Back & Search) */}
        <div className="safe-top relative z-10 flex items-center justify-between px-4 pt-3">
          <button
            type="button"
            aria-label="Back to Home"
            onClick={() => navigate('/')}
            className="inline-flex h-[42px] w-[42px] items-center justify-center rounded-full border border-white/25 bg-black/35 text-white backdrop-blur-md transition-transform active:scale-95"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <span className="text-[11px] font-medium text-white/75">
            Clip {activeIndex + 1} of {clips.length}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Playback options"
              onClick={() => setMoreOpen(true)}
              className="inline-flex h-[42px] w-[42px] items-center justify-center rounded-full border border-white/25 bg-black/35 text-white backdrop-blur-md transition-transform active:scale-95"
            >
              <Captions className="h-[18px] w-[18px]" />
            </button>
            <Link
              to="/explore"
              aria-label="Search Motion"
              className="inline-flex h-[42px] w-[42px] items-center justify-center rounded-full border border-white/25 bg-black/35 text-white backdrop-blur-md transition-transform active:scale-95"
            >
              <Search className="h-[18px] w-[18px]" />
            </Link>
          </div>
        </div>

        {/* Center Play/Pause Tap Target & Data Saver Gate */}
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center pointer-events-none">
          {playbackError ? (
            <div className="pointer-events-auto rounded-[16px] border border-white/15 bg-black/80 p-4 text-center backdrop-blur-md">
              <p className="text-xs">Playback stalled on current stream.</p>
              <Button
                size="sm"
                className="mt-2"
                onClick={() => {
                  setPlaybackError(false);
                  setIsPlaying(true);
                }}
              >
                Retry playback
              </Button>
            </div>
          ) : (
            <button
              type="button"
              aria-label={isPlaying ? 'Pause clip' : 'Play clip'}
              onClick={() => setIsPlaying((p) => !p)}
              className={`pointer-events-auto inline-flex h-14 w-14 items-center justify-center rounded-full border border-white/20 bg-black/55 text-white transition-opacity ${
                isPlaying ? 'opacity-0 hover:opacity-100 focus-visible:opacity-100' : 'opacity-100'
              }`}
            >
              {isPlaying ? <Pause className="h-6 w-6" /> : <Play className="h-6 w-6 translate-x-0.5" />}
            </button>
          )}

          {isBuffering ? (
            <span
              role="status"
              aria-live="polite"
              className="mt-2.5 inline-flex items-center gap-2 rounded-full bg-black/75 px-3 py-1 text-[11px] font-medium text-white"
            >
              <span className="h-3 w-3 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              Buffering…
            </span>
          ) : dataSaver && !isPlaying ? (
            <span className="mt-2.5 rounded-full bg-black/75 px-3 py-1 text-[11px] font-medium text-white/95">
              Data Saver paused autoplay · Tap Play
            </span>
          ) : !isPlaying ? (
            <span className="mt-2.5 rounded-full bg-black/70 px-3 py-1 text-[11px] font-medium text-white/90">
              Paused · {formatDuration(progressSec)} / {formatDuration(totalSec)}
            </span>
          ) : null}
        </div>

        {/* Bottom Creator Info + Right Action Rail */}
        <div className="safe-bottom absolute inset-x-0 bottom-0 z-10 space-y-3 px-4 pb-5">
          <div className="flex items-end justify-between gap-3">
            <CreatorInformation
              clip={activeClip}
              isOwnClip={activeUserId === activeClip.author.id}
              isFollowing={isFollowingAuthor}
              onToggleFollow={() => handleToggleFollow(activeClip.author.id)}
              captionsText={activeMedia.captionsText}
              showCaptions={showCaptions}
            />

            <MotionActionRail
              liked={activeClip.viewerState.liked}
              saved={activeClip.viewerState.saved}
              likesCount={activeClip.counters.likes}
              commentsCount={activeClip.counters.comments}
              heartPulse={heartPulse}
              onLike={() => handleLike(activeClip)}
              onComment={() => setCommentsOpen(true)}
              onShare={() => handleShare(activeClip)}
              onSave={() => handleSave(activeClip.id)}
              onMore={() => {
                wasPlayingBeforeStudio.current = isPlaying;
                setIsPlaying(false);
                videoRef.current?.pause();
                if (activeUserId === activeClip.author.id) {
                  setStudioOpen(true);
                } else {
                  setControlsOpen(true);
                }
              }}
            />
          </div>

          {/* Slim Edge-to-Edge Playback Progress + Accessible Next/Prev Controls */}
          <div className="space-y-2 pt-1">
            <div
              role="progressbar"
              aria-label="Video playback progress"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-[2.5px] w-full overflow-hidden rounded-full bg-white/25"
            >
              <div
                className="h-full bg-[var(--accent-primary)] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              <button
                type="button"
                disabled={activeIndex === 0}
                onClick={() => goToClip(activeIndex - 1)}
                className="inline-flex min-h-[36px] items-center justify-center gap-1 justify-self-start rounded-full border border-white/20 bg-black/55 px-3 text-[11px] font-medium text-white/95 disabled:opacity-35"
              >
                <ChevronUp className="h-3.5 w-3.5" />
                Previous clip
              </button>

              <button
                type="button"
                aria-label={isMuted ? 'Unmute video' : 'Mute video'}
                onClick={() => setIsMuted((m) => !m)}
                className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-full border border-white/20 bg-black/60 px-3 text-[11px] font-semibold tabular-nums text-white"
              >
                {isMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                <span>
                  {formatDuration(progressSec)} / {formatDuration(totalSec)}
                </span>
              </button>

              <button
                type="button"
                disabled={activeIndex >= clips.length - 1}
                onClick={() => goToClip(activeIndex + 1)}
                className="inline-flex min-h-[36px] items-center justify-center gap-1 justify-self-end rounded-full border border-white/20 bg-black/55 px-3 text-[11px] font-medium text-white/95 disabled:opacity-35"
              >
                Next clip
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Motion Options Bottom Sheet */}
      <BottomSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="Playback & Safety"
      >
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => setShowCaptions((c) => !c)}
            className="flex min-h-[46px] w-full items-center justify-between rounded-[12px] px-3 text-sm text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <span className="flex items-center gap-3">
              <Captions className="h-[18px] w-[18px] text-[var(--text-secondary)]" />
              {showCaptions ? 'Hide captions' : 'Show captions'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setDataSaver(!dataSaver)}
            className="flex min-h-[46px] w-full items-center justify-between rounded-[12px] px-3 text-sm text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <span className="flex items-center gap-3">
              <Wifi className="h-[18px] w-[18px] text-[var(--text-secondary)]" />
              Data Saver Mode
            </span>
            <span className="text-xs font-semibold text-[var(--accent-primary)]">
              {dataSaver ? 'ON' : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMoreOpen(false);
              setReportTarget(activeClip);
            }}
            className="flex min-h-[46px] w-full items-center gap-3 rounded-[12px] px-3 text-sm font-medium text-[var(--status-error)] hover:bg-[var(--status-error-bg)]"
          >
            <Flag className="h-[18px] w-[18px]" />
            Report Motion clip
          </button>
        </div>
      </BottomSheet>

      {/* Motion Comments Bottom Sheet */}
      <BottomSheet
        open={commentsOpen}
        onClose={() => setCommentsOpen(false)}
        title={`Comments (${activeClip.counters.comments})`}
      >
        <div className="space-y-3">
          {commentsQuery.isLoading ? (
            <p className="text-xs text-[var(--text-muted)]">Loading comments...</p>
          ) : (commentsQuery.data?.length ?? 0) === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No comments yet.</p>
          ) : (
            <ul className="max-h-60 space-y-2.5 overflow-y-auto">
              {commentsQuery.data?.map((cmt) => (
                <li key={cmt.id} className="text-xs leading-relaxed">
                  <span className="font-semibold text-[var(--text-primary)]">
                    @{cmt.author.username}
                  </span>{' '}
                  <span className="text-[var(--text-secondary)]">{cmt.body}</span>
                </li>
              ))}
            </ul>
          )}

          {activeUserId ? (
            <form onSubmit={handleAddComment} className="flex gap-2 border-t border-[var(--border-subtle)] pt-3">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Add a comment..."
                aria-label="Add a comment"
                className="min-h-[42px] flex-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-secondary)] px-4 text-xs text-[var(--text-primary)]"
              />
              <Button type="submit" size="sm" disabled={!commentText.trim()}>
                Post
              </Button>
            </form>
          ) : null}
        </div>
      </BottomSheet>

      {activeUserId === activeClip.author.id ? (
        <PostStudioSheet
          open={studioOpen}
          post={activeClip}
          onClose={() => {
            setStudioOpen(false);
            if (wasPlayingBeforeStudio.current && !dataSaver) {
              setIsPlaying(true);
              void videoRef.current?.play().catch(() => undefined);
            }
          }}
        />
      ) : (
        <MotionControlsSheet
          open={controlsOpen}
          clip={activeClip}
          speed={playbackSpeed}
          loop={loopEnabled}
          quality={videoQuality}
          showCaptions={showCaptions}
          hasCaptions={Boolean(activeMedia.captionsText)}
          dataSaver={dataSaver}
          onChangeSpeed={(s) => {
            setPlaybackSpeed(s);
            if (activeUserId) {
              void projectXService.updatePlaybackPreferences(activeUserId, { speed: s });
            }
          }}
          onToggleLoop={(next) => {
            setLoopEnabled(next);
            if (activeUserId) {
              void projectXService.updatePlaybackPreferences(activeUserId, { loop: next });
            }
          }}
          onChangeQuality={(q) => {
            setVideoQuality(q);
            if (q === 'data-saver') setDataSaver(true);
            if (activeUserId) {
              void projectXService.updatePlaybackPreferences(activeUserId, { quality: q });
            }
          }}
          onToggleCaptions={setShowCaptions}
          onToggleDataSaver={setDataSaver}
          onAdvanceNext={() => goToClip(Math.min(clips.length - 1, activeIndex + 1))}
          onClose={() => {
            setControlsOpen(false);
            if (wasPlayingBeforeStudio.current && !dataSaver) {
              setIsPlaying(true);
              void videoRef.current?.play().catch(() => undefined);
            }
          }}
        />
      )}

      {reportTarget ? (
        <ReportModal
          open={Boolean(reportTarget)}
          onClose={() => setReportTarget(null)}
          targetType="post"
          targetId={reportTarget.id}
          targetLabel={`@${reportTarget.author.username}'s Motion clip`}
        />
      ) : null}
    </div>
  );
}
