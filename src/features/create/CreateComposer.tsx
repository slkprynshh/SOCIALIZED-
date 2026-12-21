import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  Film,
  Hash,
  ImagePlus,
  Loader2,
  MapPin,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { PERFORMANCE_BUDGETS } from '@/config/env';
import type { InterestCategory, ProcessingStatus, StyliqPillar } from '@/contracts';
import { formatBytes } from '@/lib/format';
import { projectXService } from '@/services/projectXService';
import { useAppStore } from '@/stores/appStore';
import {
  PILLAR_ITEMS,
  getDefaultCategoryForPillar,
  getPillarLabel,
} from '@/features/home/pillars';
import { Button } from '@/components/ui/Primitives';

const CAPTION_MAX = 1200;

const PILLAR_ICONS: Record<StyliqPillar, React.ComponentType<{ className?: string }>> = {
  people: Users,
  places: MapPin,
  life: Sun,
};

type AspectPreset = '4:5' | '1:1' | '16:9';

const ASPECT_PRESETS: Array<{ id: AspectPreset; label: string; ratio: number }> = [
  { id: '4:5', label: '4:5', ratio: 0.8 },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
];

interface SelectedMediaItem {
  id: string;
  file: File | null;
  previewUrl: string;
  kind: 'image' | 'video';
  naturalRatio: number;
  durationSec?: number;
  name: string;
}

export interface CreateComposerProps {
  onPublished?: (pillar: StyliqPillar) => void;
  onClose?: () => void;
  inModal?: boolean;
  showDrafts?: boolean;
  initialPillar?: StyliqPillar | null;
}

function makeSampleFrameDataUrl(label: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000" viewBox="0 0 800 1000"><rect width="100%" height="100%" fill="#F3F4F6"/><circle cx="540" cy="280" r="160" fill="#111111" fill-opacity="0.06"/><rect x="64" y="64" width="672" height="872" rx="32" fill="none" stroke="#111111" stroke-opacity="0.08" stroke-width="2"/><text x="64" y="760" font-family="system-ui,sans-serif" font-weight="600" font-size="42" fill="#111111">${label}</text><text x="64" y="818" font-family="system-ui,sans-serif" font-size="24" fill="#6B7280">Original proportion · EXIF stripped</text></svg>`,
  )}`;
}

function readBlobAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read selected file.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Encodes an uploaded photo for dev API transport (< maxBytes) while
 * preserving natural colors, skin tones, and exact aspect ratio.
 * Zero beauty filters or image enhancements are applied.
 */
async function serializeImageForUpload(
  file: File,
  previewUrl: string,
  maxBytes: number,
): Promise<string> {
  if (file.size <= Math.floor(maxBytes * 0.7)) {
    return readBlobAsDataUrl(file);
  }
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode selected image.'));
    el.src = previewUrl;
  });

  const attempts = [
    { maxEdge: 1200, quality: 0.82 },
    { maxEdge: 960, quality: 0.72 },
    { maxEdge: 720, quality: 0.62 },
  ];

  for (const { maxEdge, quality } of attempts) {
    const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || 800) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 1000) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) break;
    ctx.drawImage(img, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length <= maxBytes) return dataUrl;
  }

  return readBlobAsDataUrl(file);
}

async function captureVideoPosterDataUrl(previewUrl: string): Promise<string | null> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.src = previewUrl;

    const cleanup = () => {
      video.removeAttribute('src');
      video.load();
    };

    video.onloadeddata = () => {
      try {
        const targetTime = Math.min(0.25, Math.max(0, (video.duration || 0) / 4));
        video.currentTime = targetTime;
      } catch {
        cleanup();
        resolve(null);
      }
    };

    video.onseeked = () => {
      try {
        const scale = Math.min(1, 960 / Math.max(video.videoWidth || 1, video.videoHeight || 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round((video.videoWidth || 720) * scale));
        canvas.height = Math.max(1, Math.round((video.videoHeight || 1280) * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          cleanup();
          resolve(null);
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        cleanup();
        resolve(dataUrl);
      } catch {
        cleanup();
        resolve(null);
      }
    };

    video.onerror = () => {
      cleanup();
      resolve(null);
    };
  });
}

function isSupportedVideo(file: File): boolean {
  if (file.type === 'video/mp4' || file.type === 'video/webm' || file.type === 'video/quicktime') {
    return true;
  }
  const ext = file.name.toLowerCase();
  return ext.endsWith('.mp4') || ext.endsWith('.webm') || ext.endsWith('.mov');
}

export function CreateComposer({
  onPublished,
  onClose,
  inModal = false,
  showDrafts = false,
  initialPillar = null,
}: CreateComposerProps) {
  const activeUserId = useAppStore((s) => s.activeUserId);
  const drafts = useAppStore((s) => s.drafts);
  const saveDraft = useAppStore((s) => s.saveDraft);
  const deleteDraft = useAppStore((s) => s.deleteDraft);
  const setActivePillar = useAppStore((s) => s.setActivePillar);
  const setFeedMode = useAppStore((s) => s.setFeedMode);
  const pushToast = useAppStore((s) => s.pushToast);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const cancelUploadRef = useRef(false);
  const categoryErrorId = useId();
  const categoryHeadingId = useId();

  const [mediaItems, setMediaItems] = useState<SelectedMediaItem[]>([]);
  const [activePreviewIdx, setActivePreviewIdx] = useState(0);
  const [aspectPreset, setAspectPreset] = useState<AspectPreset>('4:5');
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [categoryErrorVisible, setCategoryErrorVisible] = useState(false);

  const [selectedPillar, setSelectedPillar] = useState<StyliqPillar | null>(initialPillar);
  const [caption, setCaption] = useState('');
  const [altText, setAltText] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'followers' | 'private'>('public');

  const [uploadState, setUploadState] = useState<
    'idle' | 'signing' | 'uploading' | 'processing' | 'failed' | 'published'
  >('idle');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [processingStage, setProcessingStage] = useState<ProcessingStatus | null>(null);
  const [publishedPillar, setPublishedPillar] = useState<StyliqPillar | null>(null);

  const mediaRef = useRef<SelectedMediaItem[]>([]);
  mediaRef.current = mediaItems;

  useEffect(() => {
    return () => {
      for (const item of mediaRef.current) {
        if (item.previewUrl.startsWith('blob:')) URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  const extractedTags = useMemo(() => {
    const hashtags = Array.from(new Set(caption.match(/#[a-zA-Z0-9_]+/g) ?? []));
    const mentions = Array.from(new Set(caption.match(/@[a-zA-Z0-9_]+/g) ?? []));
    return { hashtags, mentions };
  }, [caption]);

  const activeAspectRatio =
    ASPECT_PRESETS.find((p) => p.id === aspectPreset)?.ratio ?? 0.8;
  const activeItem = mediaItems[activePreviewIdx] ?? mediaItems[0] ?? null;
  const hasMedia = mediaItems.length > 0;
  const isVideoPost = mediaItems.some((m) => m.kind === 'video');
  const isBusy =
    uploadState === 'signing' ||
    uploadState === 'uploading' ||
    uploadState === 'processing';
  const canPublish = hasMedia && selectedPillar !== null && !isBusy;

  function addFiles(fileList: FileList | File[]) {
    setValidationError(null);
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    const newItems: SelectedMediaItem[] = [];
    let hasIncomingVideo = false;

    for (const file of incoming) {
      const isImage = file.type.startsWith('image/');
      const isVideo = file.type.startsWith('video/') || isSupportedVideo(file);

      if (!isImage && !isVideo) {
        setValidationError(
          'Unsupported format. Please upload JPEG/PNG/WebP photos or MP4/WebM/MOV videos.',
        );
        return;
      }

      const maxBytes = isVideo
        ? PERFORMANCE_BUDGETS.MAX_VIDEO_SIZE_BYTES
        : PERFORMANCE_BUDGETS.MAX_IMAGE_SIZE_BYTES;
      if (file.size > maxBytes) {
        setValidationError(
          `"${file.name}" exceeds the ${formatBytes(maxBytes)} cap. Compress or trim before uploading.`,
        );
        return;
      }

      if (isVideo) hasIncomingVideo = true;

      const id = `med_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const objectUrl = URL.createObjectURL(file);

      const entry: SelectedMediaItem = {
        id,
        file,
        previewUrl: objectUrl,
        kind: isVideo ? 'video' : 'image',
        naturalRatio: isVideo ? 9 / 16 : 0.8,
        name: file.name,
      };
      newItems.push(entry);

      if (isImage) {
        const img = new Image();
        img.onload = () => {
          if (img.naturalWidth && img.naturalHeight) {
            const ratio = Number((img.naturalWidth / img.naturalHeight).toFixed(3));
            setMediaItems((prev) =>
              prev.map((m) => (m.id === id ? { ...m, naturalRatio: ratio } : m)),
            );
          }
        };
        img.src = objectUrl;
      } else {
        const vid = document.createElement('video');
        vid.preload = 'metadata';
        vid.onloadedmetadata = () => {
          if (vid.duration > PERFORMANCE_BUDGETS.MAX_VIDEO_DURATION_SEC) {
            setValidationError(
              `Short videos are limited to ${PERFORMANCE_BUDGETS.MAX_VIDEO_DURATION_SEC}s in the MVP.`,
            );
            setMediaItems((prev) => prev.filter((m) => m.id !== id));
            return;
          }
          const ratio =
            vid.videoWidth && vid.videoHeight
              ? Number((vid.videoWidth / vid.videoHeight).toFixed(3))
              : 9 / 16;
          setMediaItems((prev) =>
            prev.map((m) =>
              m.id === id
                ? { ...m, durationSec: Math.max(1, Math.round(vid.duration)), naturalRatio: ratio }
                : m,
            ),
          );
        };
        vid.src = objectUrl;
      }
    }

    setMediaItems((prev) => {
      // A video post holds a single video; photos support multi-image carousel up to 10
      const base = hasIncomingVideo || prev.some((m) => m.kind === 'video') ? [] : prev;
      const merged = hasIncomingVideo ? newItems.slice(0, 1) : [...base, ...newItems].slice(0, 10);
      setActivePreviewIdx(Math.max(0, merged.length - 1));
      return merged;
    });
  }

  function removeMediaItem(id: string) {
    setMediaItems((prev) => {
      const target = prev.find((m) => m.id === id);
      if (target?.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(target.previewUrl);
      }
      const next = prev.filter((m) => m.id !== id);
      setActivePreviewIdx((idx) => Math.max(0, Math.min(idx, next.length - 1)));
      return next;
    });
  }

  function loadSampleFrame() {
    setValidationError(null);
    const sample: SelectedMediaItem = {
      id: `sample_${Date.now()}`,
      file: null,
      previewUrl: makeSampleFrameDataUrl('styliq. Frame'),
      kind: 'image',
      naturalRatio: activeAspectRatio,
      name: 'styliq-sample-frame.svg',
    };
    setMediaItems((prev) => {
      const next = prev.some((m) => m.kind === 'video') ? [sample] : [...prev, sample].slice(0, 10);
      setActivePreviewIdx(next.length - 1);
      return next;
    });
  }

  function handleSaveDraft() {
    const resolvedCategory: InterestCategory = selectedPillar
      ? getDefaultCategoryForPillar(selectedPillar)
      : 'everyday-life';
    saveDraft({
      id: `draft_${Date.now()}`,
      caption,
      locationLabel,
      category: selectedPillar ?? resolvedCategory,
      visibility,
      mediaName: activeItem?.name ?? 'Untitled frame',
      mediaKind: isVideoPost ? 'video' : 'image',
      altText,
      updatedAt: new Date().toISOString(),
    });
    pushToast('success', 'Draft saved locally');
  }

  function viewPillarInFeed(pillar: StyliqPillar) {
    setFeedMode('for-you');
    setActivePillar(pillar);
    onClose?.();
    navigate('/');
  }

  async function handlePublish(resumeFromPct = 0) {
    if (!activeUserId) {
      onClose?.();
      navigate('/auth');
      return;
    }
    if (!hasMedia) {
      setValidationError('Attach at least one photo or video before publishing.');
      return;
    }
    if (!selectedPillar) {
      setCategoryErrorVisible(true);
      return;
    }

    const finalCaption = caption.trim() || `Shared to ${getPillarLabel(selectedPillar)}`;
    setValidationError(null);
    setCategoryErrorVisible(false);
    cancelUploadRef.current = false;
    setUploadState('signing');

    try {
      const primary = mediaItems[0]!;
      const fileName =
        primary.file?.name ?? `capture_${Date.now()}.${isVideoPost ? 'mp4' : 'jpg'}`;
      const sizeBytes = primary.file?.size ?? 1_200_000;
      await projectXService.requestSignedUpload(fileName, sizeBytes);

      setUploadState('uploading');
      for (let pct = Math.max(resumeFromPct, 18); pct <= 100; pct += 28) {
        if (cancelUploadRef.current) {
          setUploadState('idle');
          setUploadProgress(0);
          pushToast('info', 'Upload cancelled');
          return;
        }
        setUploadProgress(Math.min(100, pct));
        await new Promise((r) => setTimeout(r, 75));
      }

      setUploadState('processing');

      const perItemByteBudget = Math.max(
        180_000,
        Math.floor(780_000 / Math.max(1, mediaItems.length)),
      );

      const serializedItems = await Promise.all(
        mediaItems.map(async (item) => {
          let preview = item.previewUrl;
          if (item.previewUrl.startsWith('blob:')) {
            if (item.kind === 'image' && item.file) {
              preview = await serializeImageForUpload(
                item.file,
                item.previewUrl,
                perItemByteBudget,
              );
            } else if (item.kind === 'video') {
              const poster = await captureVideoPosterDataUrl(item.previewUrl);
              preview =
                poster ??
                makeSampleFrameDataUrl(finalCaption.slice(0, 24).replace(/[<>&"]/g, ''));
            }
          }
          return {
            previewUrl: preview,
            aspectRatio: activeAspectRatio,
            altText: altText || finalCaption,
            kind: item.kind,
            durationSec: item.durationSec,
          };
        }),
      );

      const resolvedCategory = getDefaultCategoryForPillar(selectedPillar);
      const kind: 'photo' | 'motion' | 'carousel' = isVideoPost
        ? 'motion'
        : serializedItems.length > 1
          ? 'carousel'
          : 'photo';

      await projectXService.publishPost({
        authorId: activeUserId,
        kind,
        caption: finalCaption,
        locationLabel: locationLabel.trim() || undefined,
        category: resolvedCategory,
        pillar: selectedPillar,
        visibility,
        altText: altText || finalCaption,
        previewUrl: serializedItems[0]!.previewUrl,
        aspectRatio: activeAspectRatio,
        durationSec: serializedItems[0]!.durationSec,
        mediaItems: serializedItems,
        onStageChange: (stage) => setProcessingStage(stage),
      });

      setUploadState('published');
      setPublishedPillar(selectedPillar);
      await queryClient.invalidateQueries();

      const pillarLabel = getPillarLabel(selectedPillar);
      pushToast('success', `Posted to ${pillarLabel} ✓`, {
        label: 'View in feed',
        onClick: () => viewPillarInFeed(selectedPillar),
      });
      onPublished?.(selectedPillar);
    } catch (err) {
      setUploadState('failed');
      setValidationError(err instanceof Error ? err.message : 'Upload failed');
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void handlePublish(0);
      }}
      noValidate
      className="space-y-6"
    >
      {/* Hidden File Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/mp4,video/webm,video/quicktime,.mov"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) addFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*,video/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) addFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* STEP 1 — Media Selection */}
      <section aria-label="Step 1: Media selection" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            1. Media
          </h3>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--status-success-bg)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--status-success)]">
              <ShieldCheck className="h-3.5 w-3.5" />
              EXIF stripped · Zero filters
            </span>
          </div>
        </div>

        {activeItem ? (
          <div className="space-y-3">
            {/* Inline Preview Frame */}
            <div className="relative mx-auto w-full max-w-sm overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
              <div
                className="relative w-full overflow-hidden"
                style={{ aspectRatio: String(activeAspectRatio) }}
              >
                {activeItem.kind === 'video' ? (
                  <video
                    src={activeItem.previewUrl}
                    controls
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <img
                    src={activeItem.previewUrl}
                    alt={altText || activeItem.name}
                    className="h-full w-full object-cover"
                  />
                )}

                {activeItem.kind === 'video' ? (
                  <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md">
                    <Film className="h-3.5 w-3.5" />
                    Motion{activeItem.durationSec ? ` · ${activeItem.durationSec}s` : ''}
                  </span>
                ) : null}

                {mediaItems.length > 1 ? (
                  <>
                    <span className="absolute right-3 top-3 rounded-full border border-white/15 bg-black/60 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md">
                      {activePreviewIdx + 1}/{mediaItems.length}
                    </span>
                    {activePreviewIdx > 0 ? (
                      <button
                        type="button"
                        aria-label="Previous media preview"
                        onClick={() => setActivePreviewIdx((i) => Math.max(0, i - 1))}
                        className="absolute left-2.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-md transition hover:bg-black/75"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                    ) : null}
                    {activePreviewIdx < mediaItems.length - 1 ? (
                      <button
                        type="button"
                        aria-label="Next media preview"
                        onClick={() =>
                          setActivePreviewIdx((i) => Math.min(mediaItems.length - 1, i + 1))
                        }
                        className="absolute right-2.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-md transition hover:bg-black/75"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    ) : null}
                  </>
                ) : null}

                <button
                  type="button"
                  onClick={() => removeMediaItem(activeItem.id)}
                  aria-label="Remove selected media"
                  className="absolute bottom-3 right-3 inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/65 text-white backdrop-blur-md transition hover:bg-black/80"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Aspect Ratio Toggle & Carousel Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="group"
                aria-label="Aspect ratio"
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1"
              >
                {ASPECT_PRESETS.map((preset) => {
                  const active = aspectPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setAspectPreset(preset.id)}
                      className={`min-h-[30px] rounded-full px-3 text-xs font-medium transition ${
                        active
                          ? 'bg-[var(--accent-fill)] text-[var(--accent-fill-ink)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {!isVideoPost && mediaItems.length < 10 ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add slide
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    for (const item of mediaItems) {
                      if (item.previewUrl.startsWith('blob:')) URL.revokeObjectURL(item.previewUrl);
                    }
                    setMediaItems([]);
                    setActivePreviewIdx(0);
                    fileInputRef.current?.click();
                  }}
                >
                  Replace
                </Button>
              </div>
            </div>

            {/* Multi-image Thumbnail Strip */}
            {mediaItems.length > 1 ? (
              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                {mediaItems.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActivePreviewIdx(idx)}
                    aria-label={`Select slide ${idx + 1}`}
                    className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border-2 transition ${
                      idx === activePreviewIdx
                        ? 'border-[var(--accent-fill)]'
                        : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={item.previewUrl}
                      alt={`Slide ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files) addFiles(e.dataTransfer.files);
            }}
            className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
              isDragging
                ? 'border-[var(--accent-fill)] bg-[var(--accent-primary-subtle)]'
                : 'border-[var(--border-strong)] bg-[var(--bg-subtle)]/60'
            }`}
          >
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-[var(--shadow-sm)]">
              <ImagePlus className="h-6 w-6 stroke-[1.7]" />
            </div>
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              Drag &amp; drop photos or a Motion video
            </p>
            <p className="mt-1 max-w-xs text-xs text-[var(--text-muted)]">
              Single or multi-image carousel (JPEG/PNG/WebP up to 10 MB) or MP4/WebM/MOV (up to 80 MB · 90s).
            </p>

            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => fileInputRef.current?.click()}>
                <ImagePlus className="h-4 w-4" />
                Browse files
              </Button>
              <Button variant="secondary" size="sm" onClick={() => cameraInputRef.current?.click()}>
                <Camera className="h-4 w-4" />
                Camera
              </Button>
              <Button variant="ghost" size="sm" onClick={loadSampleFrame}>
                Load sample frame
              </Button>
            </div>
          </div>
        )}
      </section>

      {/* STEP 2 — Mandatory Category Selector */}
      <section aria-labelledby={categoryHeadingId} className="space-y-2.5">
        <div>
          <h3
            id={categoryHeadingId}
            className="text-sm font-bold text-[var(--text-primary)]"
          >
            Choose a Category <span className="text-[var(--status-error)]">*</span>
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            This determines where your post appears in the styliq. feed.
          </p>
        </div>

        <div
          role="radiogroup"
          aria-labelledby={categoryHeadingId}
          aria-required="true"
          aria-invalid={categoryErrorVisible && !selectedPillar ? true : undefined}
          aria-describedby={categoryErrorVisible && !selectedPillar ? categoryErrorId : undefined}
          className={`grid grid-cols-1 gap-2.5 rounded-2xl transition sm:grid-cols-3 ${
            categoryErrorVisible && !selectedPillar
              ? 'p-1.5 ring-2 ring-[var(--status-error)]/40'
              : ''
          }`}
        >
          {PILLAR_ITEMS.map((pillar) => {
            const Icon = PILLAR_ICONS[pillar.id];
            const selected = selectedPillar === pillar.id;
            return (
              <button
                key={pillar.id}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={`${pillar.label}: ${pillar.description}`}
                onClick={() => {
                  setSelectedPillar(pillar.id);
                  setCategoryErrorVisible(false);
                }}
                className={`group relative flex min-h-[72px] w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--border-focus)] active:scale-[0.985] ${
                  selected
                    ? 'border-[var(--accent-fill)] bg-[var(--accent-fill)] text-[var(--accent-fill-ink)] shadow-[var(--shadow-sm)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition ${
                    selected
                      ? 'bg-white/15 text-[var(--accent-fill-ink)]'
                      : 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <div className="min-w-0 flex-1 pr-5">
                  <div className="text-sm font-semibold leading-tight">{pillar.label}</div>
                  <div
                    className={`mt-1 text-[11px] leading-snug ${
                      selected
                        ? 'text-[var(--accent-fill-ink)]/80'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {pillar.description}
                  </div>
                </div>
                {selected ? (
                  <span
                    aria-hidden="true"
                    className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#111111]"
                  >
                    <Check className="h-3 w-3 stroke-[3]" />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {categoryErrorVisible && !selectedPillar ? (
          <p
            id={categoryErrorId}
            role="alert"
            className="text-xs font-medium text-[var(--status-error)]"
          >
            Select a category before posting.
          </p>
        ) : hasMedia && !selectedPillar ? (
          <p className="text-xs text-[var(--text-muted)]">
            Pick one of the three categories above to unlock Publish.
          </p>
        ) : null}
      </section>

      {/* STEP 3 — Details & Metadata */}
      <section aria-label="Step 3: Details and metadata" className="space-y-4">
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">3. Details</h3>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="create-caption" className="text-xs font-medium text-[var(--text-secondary)]">
              Caption
            </label>
            <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
              {caption.length} / {CAPTION_MAX}
            </span>
          </div>
          <textarea
            id="create-caption"
            rows={3}
            maxLength={CAPTION_MAX}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Tell the story, add #hashtags or @mentions..."
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
          {extractedTags.hashtags.length > 0 || extractedTags.mentions.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {extractedTags.hashtags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-0.5 rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]"
                >
                  <Hash className="h-3 w-3" />
                  {tag.slice(1)}
                </span>
              ))}
              {extractedTags.mentions.map((m) => (
                <span
                  key={m}
                  className="inline-flex items-center rounded-full bg-[var(--accent-primary-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-primary)]"
                >
                  {m}
                </span>
              ))}
            </div>
          ) : null}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="create-location"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Location tag (optional)
            </label>
            <div className="relative">
              <MapPin
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              />
              <input
                id="create-location"
                type="text"
                maxLength={80}
                value={locationLabel}
                onChange={(e) => setLocationLabel(e.target.value)}
                placeholder={
                  selectedPillar === 'places'
                    ? 'e.g., Third Wave Coffee, Indiranagar'
                    : 'Bandra, Mumbai'
                }
                className="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="create-visibility"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Audience &amp; privacy
            </label>
            <select
              id="create-visibility"
              value={visibility}
              onChange={(e) =>
                setVisibility(e.target.value as 'public' | 'followers' | 'private')
              }
              className="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
            >
              <option value="public">Public</option>
              <option value="followers">Followers only</option>
              <option value="private">Only me (Private)</option>
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="create-alt"
            className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
          >
            Accessibility alt text (optional)
          </label>
          <input
            id="create-alt"
            type="text"
            maxLength={300}
            value={altText}
            onChange={(e) => setAltText(e.target.value)}
            placeholder="Describe the image or video for screen readers"
            className="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
        </div>
      </section>

      {validationError ? (
        <div
          role="alert"
          className="rounded-xl bg-[var(--status-error-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--status-error)]"
        >
          {validationError}
        </div>
      ) : null}

      {/* Upload Progress & Status */}
      {uploadState !== 'idle' ? (
        <div
          role="status"
          aria-live="polite"
          className="space-y-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4"
        >
          <div className="flex items-center justify-between text-xs font-medium text-[var(--text-primary)]">
            <span className="flex items-center gap-2">
              {uploadState === 'published' ? (
                <CheckCircle2 className="h-4 w-4 text-[var(--status-success)]" />
              ) : uploadState === 'failed' ? (
                <XCircle className="h-4 w-4 text-[var(--status-error)]" />
              ) : (
                <Loader2 className="h-4 w-4 animate-spin text-[var(--text-primary)]" />
              )}
              {uploadState === 'signing' && 'Preparing secure signed upload...'}
              {uploadState === 'uploading' && `Uploading (${uploadProgress}%)`}
              {uploadState === 'processing' &&
                `Processing: ${processingStage?.replace('_', ' ') ?? 'queued'}...`}
              {uploadState === 'failed' && `Upload paused at ${uploadProgress}%.`}
              {uploadState === 'published' &&
                `Posted to ${publishedPillar ? getPillarLabel(publishedPillar) : 'feed'} ✓`}
            </span>

            {uploadState === 'uploading' ? (
              <button
                type="button"
                onClick={() => {
                  cancelUploadRef.current = true;
                }}
                className="text-xs font-semibold text-[var(--status-error)] hover:underline"
              >
                Cancel
              </button>
            ) : null}
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
            <div
              className="h-full rounded-full bg-[var(--accent-fill)] transition-all duration-150"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>

          {uploadState === 'failed' ? (
            <Button size="sm" variant="secondary" onClick={() => void handlePublish(uploadProgress)}>
              <RotateCcw className="h-4 w-4" />
              Resume upload
            </Button>
          ) : null}

          {uploadState === 'published' && publishedPillar ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={() => viewPillarInFeed(publishedPillar)}>
                View in {getPillarLabel(publishedPillar)} feed
              </Button>
              {inModal && onClose ? (
                <Button size="sm" variant="secondary" onClick={onClose}>
                  Done
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Actions Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
        <Button type="button" variant="secondary" size="sm" onClick={handleSaveDraft}>
          <FileText className="h-4 w-4" />
          Save draft
        </Button>

        <div className="flex items-center gap-2">
          {inModal && onClose ? (
            <Button type="button" variant="ghost" size="sm" onClick={onClose}>
              Cancel
            </Button>
          ) : null}
          <Button
            type="submit"
            disabled={!canPublish}
            className="rounded-full px-6 font-semibold"
          >
            <Upload className="h-4 w-4" />
            Publish
          </Button>
        </div>
      </div>

      {/* Optional Local Drafts (shown on /create page) */}
      {showDrafts && drafts.length > 0 ? (
        <div className="border-t border-[var(--border-subtle)] pt-5">
          <h3 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
            Saved local drafts ({drafts.length})
          </h3>
          <ul className="space-y-2">
            {drafts.map((draft) => (
              <li
                key={draft.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium text-[var(--text-primary)]">
                    {draft.caption || draft.mediaName || 'Untitled draft'}
                  </div>
                  <div className="text-[var(--text-muted)]">
                    {draft.category} · {draft.visibility} · {draft.mediaKind}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setCaption(draft.caption);
                      setLocationLabel(draft.locationLabel);
                      setAltText(draft.altText);
                      setVisibility(draft.visibility);
                      if (
                        draft.category === 'people' ||
                        draft.category === 'places' ||
                        draft.category === 'life'
                      ) {
                        setSelectedPillar(draft.category);
                      }
                      pushToast('info', 'Draft loaded into editor');
                    }}
                  >
                    Load
                  </Button>
                  <button
                    type="button"
                    aria-label="Delete draft"
                    onClick={() => deleteDraft(draft.id)}
                    className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--status-error)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </form>
  );
}
