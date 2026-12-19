import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  Camera,
  CheckCircle2,
  FileText,
  ImagePlus,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { PERFORMANCE_BUDGETS } from '@/config/env';
import type { InterestCategory, ProcessingStatus } from '@/contracts';
import { INTEREST_LABELS, formatBytes } from '@/lib/format';
import { projectXService } from '@/services/projectXService';
import { useAppStore } from '@/stores/appStore';
import { Badge, Button, Card } from '@/components/ui/Primitives';

const CATEGORIES = Object.keys(INTEREST_LABELS) as InterestCategory[];

export function CreatePage() {
  const activeUserId = useAppStore((s) => s.activeUserId);
  const drafts = useAppStore((s) => s.drafts);
  const saveDraft = useAppStore((s) => s.saveDraft);
  const deleteDraft = useAppStore((s) => s.deleteDraft);
  const pushToast = useAppStore((s) => s.pushToast);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const cancelUploadRef = useRef(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [mediaKind, setMediaKind] = useState<'image' | 'video'>('image');
  const [aspectRatio, setAspectRatio] = useState<number>(0.8);
  const [durationSec, setDurationSec] = useState<number | undefined>(undefined);
  const [validationError, setValidationError] = useState<string | null>(null);

  const [caption, setCaption] = useState('');
  const [altText, setAltText] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [category, setCategory] = useState<InterestCategory>('everyday-life');
  const [visibility, setVisibility] = useState<'public' | 'followers' | 'private'>('public');

  const [uploadState, setUploadState] = useState<
    'idle' | 'signing' | 'uploading' | 'processing' | 'failed' | 'published'
  >('idle');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [processingStage, setProcessingStage] = useState<ProcessingStatus | null>(null);
  const [simulateDrop, setSimulateDrop] = useState(false);

  useEffect(() => {
    return () => {
      if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function handleFileChosen(file: File | undefined) {
    setValidationError(null);
    if (!file) return;

    const isImage = file.type.startsWith('image/');
    const isVideo = file.type.startsWith('video/');
    if (!isImage && !isVideo) {
      setValidationError('Unsupported file format. Please choose a JPEG/PNG/WebP photo or MP4/WebM short video.');
      return;
    }

    const maxBytes = isVideo
      ? PERFORMANCE_BUDGETS.MAX_VIDEO_SIZE_BYTES
      : PERFORMANCE_BUDGETS.MAX_IMAGE_SIZE_BYTES;
    if (file.size > maxBytes) {
      setValidationError(
        `File exceeds the client usability cap (${formatBytes(maxBytes)}). Compress or trim before uploading.`,
      );
      return;
    }

    if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    const objectUrl = URL.createObjectURL(file);
    setSelectedFile(file);
    setPreviewUrl(objectUrl);
    setMediaKind(isVideo ? 'video' : 'image');

    if (isImage) {
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth && img.naturalHeight) {
          setAspectRatio(Number((img.naturalWidth / img.naturalHeight).toFixed(3)));
        }
      };
      img.src = objectUrl;
      setDurationSec(undefined);
    } else {
      const vid = document.createElement('video');
      vid.preload = 'metadata';
      vid.onloadedmetadata = () => {
        if (vid.duration > PERFORMANCE_BUDGETS.MAX_VIDEO_DURATION_SEC) {
          setValidationError(
            `Short videos are limited to ${PERFORMANCE_BUDGETS.MAX_VIDEO_DURATION_SEC}s in the MVP.`,
          );
          return;
        }
        setDurationSec(Math.max(1, Math.round(vid.duration)));
        if (vid.videoWidth && vid.videoHeight) {
          setAspectRatio(Number((vid.videoWidth / vid.videoHeight).toFixed(3)));
        }
      };
      vid.src = objectUrl;
    }
  }

  function handleSaveDraft() {
    saveDraft({
      id: `draft_${Date.now()}`,
      caption,
      locationLabel,
      category,
      visibility,
      mediaName: selectedFile?.name ?? 'Untitled frame',
      mediaKind,
      altText,
      updatedAt: new Date().toISOString(),
    });
    pushToast('success', 'Draft saved locally');
  }

  async function handlePublish(resumeFromPct = 0) {
    if (!activeUserId) {
      navigate('/auth');
      return;
    }
    if (!caption.trim()) {
      setValidationError('Please add a caption describing your post.');
      return;
    }
    if (!previewUrl) {
      setValidationError('Choose a photo or short video first.');
      return;
    }

    setValidationError(null);
    cancelUploadRef.current = false;
    setUploadState('signing');

    try {
      const fileName = selectedFile?.name ?? `capture_${Date.now()}.${mediaKind === 'video' ? 'mp4' : 'jpg'}`;
      const sizeBytes = selectedFile?.size ?? 1_200_000;
      await projectXService.requestSignedUpload(fileName, sizeBytes);

      setUploadState('uploading');
      for (let pct = Math.max(resumeFromPct, 15); pct <= 100; pct += 25) {
        if (cancelUploadRef.current) {
          setUploadState('idle');
          setUploadProgress(0);
          pushToast('info', 'Upload cancelled');
          return;
        }
        if (simulateDrop && pct >= 50) {
          setSimulateDrop(false);
          setUploadState('failed');
          return;
        }
        setUploadProgress(Math.min(100, pct));
        await new Promise((r) => setTimeout(r, 90));
      }

      setUploadState('processing');
      const finalPreview = previewUrl.startsWith('blob:')
        ? `data:image/svg+xml;utf8,${encodeURIComponent(
            `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000" viewBox="0 0 800 1000"><rect width="100%" height="100%" fill="#EAE5DC"/><text x="50%" y="48%" text-anchor="middle" font-family="Georgia,serif" font-size="36" fill="#171717">${caption.slice(0, 28)}</text><text x="50%" y="55%" text-anchor="middle" font-family="system-ui,sans-serif" font-size="20" fill="#524D47">Uploaded · EXIF stripped</text></svg>`,
          )}`
        : previewUrl;

      await projectXService.publishPost({
        authorId: activeUserId,
        kind: mediaKind === 'video' ? 'motion' : 'photo',
        caption,
        locationLabel: locationLabel || undefined,
        category,
        visibility,
        altText: altText || caption,
        previewUrl: finalPreview,
        aspectRatio,
        durationSec,
        onStageChange: (stage) => setProcessingStage(stage),
      });

      setUploadState('published');
      await queryClient.invalidateQueries();
      pushToast('success', 'Published! Backend confirmed EXIF stripping and processing.');
    } catch (err) {
      setUploadState('failed');
      setValidationError(err instanceof Error ? err.message : 'Upload failed');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="font-editorial text-2xl font-semibold">Create</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Direct-to-storage signed upload · Original proportions preserved · Zero auto-beautification.
          </p>
        </div>
        <Badge tone="success">
          <ShieldCheck className="h-3.5 w-3.5" /> EXIF GPS stripped
        </Badge>
      </div>

      {/* Media Picker & Preview */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            className="hidden"
            onChange={(e) => handleFileChosen(e.target.files?.[0])}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*,video/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleFileChosen(e.target.files?.[0])}
          />

          <Button variant="secondary" onClick={() => fileInputRef.current?.click()}>
            <ImagePlus className="h-4 w-4" />
            Choose from gallery
          </Button>
          <Button variant="secondary" onClick={() => cameraInputRef.current?.click()}>
            <Camera className="h-4 w-4" />
            Camera capture
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setSelectedFile(null);
              setMediaKind('image');
              setAspectRatio(0.8);
              setPreviewUrl(
                `data:image/svg+xml;utf8,${encodeURIComponent(
                  '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000" viewBox="0 0 800 1000"><rect width="100%" height="100%" fill="#EFE7DA"/><circle cx="520" cy="300" r="140" fill="#B83A14" fill-opacity="0.22"/><text x="64" y="760" font-family="Georgia,serif" font-size="44" fill="#171717">Golden Hour Frame</text><text x="64" y="820" font-family="system-ui,sans-serif" font-size="24" fill="#524D47">Sample 4:5 original proportion</text></svg>',
                )}`,
              );
            }}
          >
            Load sample frame
          </Button>
        </div>

        {validationError ? (
          <div
            role="alert"
            className="rounded-[var(--radius-md)] bg-[var(--status-error-bg)] p-3 text-sm text-[var(--status-error)]"
          >
            {validationError}
          </div>
        ) : null}

        {previewUrl ? (
          <div
            className="relative mx-auto max-h-96 overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]"
            style={{ aspectRatio: String(aspectRatio) }}
          >
            {mediaKind === 'video' ? (
              <video src={previewUrl} controls className="h-full w-full object-contain" />
            ) : (
              <img
                src={previewUrl}
                alt={altText || 'Selected media preview'}
                className="h-full w-full object-contain"
              />
            )}
          </div>
        ) : (
          <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] px-6 py-10 text-center text-sm text-[var(--text-secondary)]">
            Select a photo (up to 10 MB) or short video (up to 80 MB / 90s). Original aspect ratios and natural skin tones remain untouched.
          </div>
        )}

        <div className="grid gap-4">
          <div>
            <label htmlFor="create-caption" className="mb-1 block text-sm font-medium">
              Caption
            </label>
            <textarea
              id="create-caption"
              rows={3}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Write a story, GRWM notes, or #hashtags..."
              className="w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3 text-sm"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="create-alt" className="mb-1 block text-sm font-medium">
                Accessibility alt text
              </label>
              <input
                id="create-alt"
                type="text"
                value={altText}
                onChange={(e) => setAltText(e.target.value)}
                placeholder="Describe the image for screen readers"
                className="min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm"
              />
            </div>

            <div>
              <label htmlFor="create-location" className="mb-1 block text-sm font-medium">
                Place / neighbourhood (optional)
              </label>
              <input
                id="create-location"
                type="text"
                value={locationLabel}
                onChange={(e) => setLocationLabel(e.target.value)}
                placeholder="Bandra, Mumbai"
                className="min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="create-category" className="mb-1 block text-sm font-medium">
                Category
              </label>
              <select
                id="create-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as InterestCategory)}
                className="min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {INTEREST_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="create-visibility" className="mb-1 block text-sm font-medium">
                Audience & privacy
              </label>
              <select
                id="create-visibility"
                value={visibility}
                onChange={(e) =>
                  setVisibility(e.target.value as 'public' | 'followers' | 'private')
                }
                className="min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm"
              >
                <option value="public">Public</option>
                <option value="followers">Followers only</option>
                <option value="private">Only me (Private)</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={simulateDrop}
              onChange={(e) => setSimulateDrop(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
            <span>Simulate interrupted mobile network mid-upload (tests resumable recovery)</span>
          </label>
        </div>

        {/* Upload & Worker Processing Progress */}
        {uploadState !== 'idle' ? (
          <div
            role="status"
            aria-live="polite"
            className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4 space-y-2"
          >
            <div className="flex items-center justify-between text-xs font-medium">
              <span className="flex items-center gap-2">
                {uploadState === 'published' ? (
                  <CheckCircle2 className="h-4 w-4 text-[var(--status-success)]" />
                ) : uploadState === 'failed' ? (
                  <XCircle className="h-4 w-4 text-[var(--status-error)]" />
                ) : (
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
                )}
                {uploadState === 'signing' && 'Requesting signed direct-to-storage URL...'}
                {uploadState === 'uploading' && `Uploading chunks directly to storage (${uploadProgress}%)`}
                {uploadState === 'processing' &&
                  `Worker processing: ${processingStage?.replace('_', ' ') ?? 'queued'}...`}
                {uploadState === 'failed' &&
                  `Upload paused at ${uploadProgress}% due to network interruption.`}
                {uploadState === 'published' && 'Published after server scan and verification!'}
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

            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
              <div
                className="h-full bg-[var(--accent-primary)] transition-all duration-150"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>

            {uploadState === 'failed' ? (
              <Button size="sm" variant="secondary" onClick={() => handlePublish(uploadProgress)}>
                <RotateCcw className="h-4 w-4" />
                Resume upload from {uploadProgress}%
              </Button>
            ) : null}

            {uploadState === 'published' ? (
              <Button size="sm" onClick={() => navigate('/')}>
                View on Home feed
              </Button>
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={handleSaveDraft}>
            <FileText className="h-4 w-4" />
            Save draft
          </Button>
          <Button
            onClick={() => handlePublish(0)}
            disabled={uploadState === 'uploading' || uploadState === 'processing'}
          >
            <Upload className="h-4 w-4" />
            Publish post
          </Button>
        </div>
      </Card>

      {/* Local Drafts */}
      {drafts.length > 0 ? (
        <Card className="p-5">
          <h2 className="mb-3 text-sm font-semibold">Saved local drafts ({drafts.length})</h2>
          <ul className="space-y-2">
            {drafts.map((draft) => (
              <li
                key={draft.id}
                className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium">
                    {draft.caption || draft.mediaName || 'Untitled draft'}
                  </div>
                  <div className="text-[var(--text-muted)]">
                    {draft.visibility} · {draft.mediaKind}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setCaption(draft.caption);
                      setLocationLabel(draft.locationLabel);
                      setAltText(draft.altText);
                      setVisibility(draft.visibility);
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
        </Card>
      ) : null}
    </div>
  );
}
