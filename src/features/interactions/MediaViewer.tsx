import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { MediaAsset } from '@/contracts';

export function MediaViewer({
  open,
  media,
  initialIndex = 0,
  authorUsername,
  onClose,
}: {
  open: boolean;
  media: MediaAsset[];
  initialIndex?: number;
  authorUsername: string;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(initialIndex);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    setIndex(initialIndex);
    setZoomed(false);
  }, [initialIndex, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight' && index < media.length - 1) {
        setIndex((i) => i + 1);
        setZoomed(false);
      } else if (e.key === 'ArrowLeft' && index > 0) {
        setIndex((i) => i - 1);
        setZoomed(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, index, media.length, onClose]);

  if (!open || media.length === 0) return null;
  const current = media[index] ?? media[0]!;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Immersive media viewer for @${authorUsername}`}
      className="fixed inset-0 z-[var(--z-modal)] flex flex-col bg-[#080808]/95 text-[#F7F4ED]"
    >
      {/* Top Bar */}
      <div className="safe-top flex items-center justify-between px-4 py-3">
        <div className="text-[13px] text-white/80">
          @{authorUsername}
          {media.length > 1 ? ` · ${index + 1} / ${media.length}` : ''}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label={zoomed ? 'Zoom out' : 'Zoom in'}
            onClick={() => setZoomed((z) => !z)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
          >
            {zoomed ? <ZoomOut className="h-5 w-5" /> : <ZoomIn className="h-5 w-5" />}
          </button>
          <button
            type="button"
            aria-label="Close media viewer"
            onClick={onClose}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Centered Media Canvas */}
      <div className="relative flex flex-1 items-center justify-center overflow-auto p-3">
        <img
          src={current.previewUrl}
          alt={current.altText || `Photo by @${authorUsername}`}
          onDoubleClick={() => setZoomed((z) => !z)}
          className={`max-h-full max-w-full object-contain transition-transform duration-200 ease-out ${
            zoomed ? 'scale-150 cursor-zoom-out' : 'scale-100 cursor-zoom-in'
          }`}
        />

        {media.length > 1 && index > 0 ? (
          <button
            type="button"
            aria-label="Previous media"
            onClick={() => {
              setIndex((i) => i - 1);
              setZoomed(false);
            }}
            className="absolute left-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
        ) : null}

        {media.length > 1 && index < media.length - 1 ? (
          <button
            type="button"
            aria-label="Next media"
            onClick={() => {
              setIndex((i) => i + 1);
              setZoomed(false);
            }}
            className="absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
