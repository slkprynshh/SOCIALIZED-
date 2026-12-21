import { useState } from 'react';
import type { CoverCrop, PostItem, PostSettings } from '@/contracts';

export function AdjustCoverScreen({
  post,
  settings,
  saving,
  onSave,
}: {
  post: PostItem;
  settings: PostSettings;
  saving: boolean;
  onSave: (patch: { coverMediaId: string; coverCrop: CoverCrop }) => void;
}) {
  const [selectedMediaId, setSelectedMediaId] = useState(
    settings.coverMediaId ?? post.media[0]!.id,
  );
  const [zoom, setZoom] = useState(settings.coverCrop?.zoom ?? 1);
  const [posY, setPosY] = useState(settings.coverCrop?.y ?? 50);

  const selectedMedia =
    post.media.find((m) => m.id === selectedMediaId) ?? post.media[0]!;

  return (
    <div className="space-y-4">
      <div
        className="mx-auto aspect-[4/5] w-48 overflow-hidden rounded-[14px] border"
        style={{ borderColor: 'var(--studio-border)' }}
      >
        <img
          src={selectedMedia.posterUrl ?? selectedMedia.previewUrl}
          alt={selectedMedia.altText || 'Cover preview'}
          className="h-full w-full object-cover transition-transform duration-150"
          style={{
            objectPosition: `50% ${posY}%`,
            transform: `scale(${zoom})`,
          }}
        />
      </div>

      {post.media.length > 1 ? (
        <div className="space-y-1.5">
          <span className="text-[12px] font-medium" style={{ color: 'var(--studio-ink-secondary)' }}>
            Choose cover frame
          </span>
          <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
            {post.media.map((m, idx) => {
              const active = m.id === selectedMediaId;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMediaId(m.id)}
                  aria-label={`Select frame ${idx + 1} as cover`}
                  className="h-14 w-14 shrink-0 overflow-hidden rounded-[10px] border-2"
                  style={{
                    borderColor: active ? 'var(--studio-accent)' : 'transparent',
                  }}
                >
                  <img
                    src={m.posterUrl ?? m.previewUrl}
                    alt={`Frame ${idx + 1}`}
                    className="h-full w-full object-cover"
                  />
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      <div
        className="space-y-3 rounded-[16px] border p-4"
        style={{
          backgroundColor: 'var(--studio-card)',
          borderColor: 'var(--studio-border)',
        }}
      >
        <label className="block space-y-1.5">
          <div className="flex justify-between text-[12px]">
            <span style={{ color: 'var(--studio-ink)' }}>Preview position</span>
            <span className="tabular-nums" style={{ color: 'var(--studio-ink-muted)' }}>
              {posY}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={posY}
            onChange={(e) => setPosY(Number(e.target.value))}
            className="w-full accent-[var(--studio-accent)]"
          />
        </label>

        <label className="block space-y-1.5">
          <div className="flex justify-between text-[12px]">
            <span style={{ color: 'var(--studio-ink)' }}>Preview zoom</span>
            <span className="tabular-nums" style={{ color: 'var(--studio-ink-muted)' }}>
              {zoom.toFixed(1)}×
            </span>
          </div>
          <input
            type="range"
            min={1}
            max={2}
            step={0.1}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="w-full accent-[var(--studio-accent)]"
          />
        </label>
      </div>

      <p className="text-[11px]" style={{ color: 'var(--studio-ink-muted)' }}>
        Non-destructive profile-grid preview only. Original uploaded media and natural tones are never modified.
      </p>

      <button
        type="button"
        disabled={saving}
        onClick={() => onSave({ coverMediaId: selectedMediaId, coverCrop: { x: 50, y: posY, zoom } })}
        className="min-h-[46px] w-full rounded-[14px] text-[14px] font-semibold transition active:scale-[0.98] disabled:opacity-50"
        style={{
          backgroundColor: 'var(--studio-accent)',
          color: 'var(--studio-accent-ink)',
        }}
      >
        {saving ? 'Saving cover…' : 'Save cover preview'}
      </button>
    </div>
  );
}
