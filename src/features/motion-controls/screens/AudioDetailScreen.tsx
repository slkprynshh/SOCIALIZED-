import { Bookmark, Lock, Music2 } from 'lucide-react';
import type { AudioInfo } from '@/contracts';

function formatAudioDuration(sec: number | null): string {
  if (sec === null) return 'Original audio';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function AudioDetailScreen({
  audio,
  saving,
  onToggleSave,
}: {
  audio: AudioInfo | undefined;
  saving: boolean;
  onToggleSave: () => void;
}) {
  if (!audio) {
    return (
      <p className="py-6 text-center text-[13px]" style={{ color: 'var(--studio-ink-muted)' }}>
        Audio details are unavailable for this Motion clip.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div
        className="flex items-center gap-3.5 rounded-[18px] border p-4"
        style={{ backgroundColor: 'var(--studio-card)', borderColor: 'var(--studio-border)' }}
      >
        <div
          className="flex h-[68px] w-[68px] shrink-0 items-center justify-center overflow-hidden rounded-[14px]"
          style={{ backgroundColor: 'var(--studio-tile)' }}
        >
          {audio.artworkUrl ? (
            <img
              src={audio.artworkUrl}
              alt={audio.title}
              className="h-full w-full object-cover"
            />
          ) : (
            <Music2 className="h-7 w-7" style={{ color: 'var(--studio-ink-muted)' }} />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[16px] font-semibold">{audio.title}</div>
          <div className="mt-0.5 text-[12px]" style={{ color: 'var(--studio-ink-secondary)' }}>
            {audio.creatorDisplayName} · {formatAudioDuration(audio.durationSec)}
          </div>
          <div
            className="mt-1.5 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium"
            style={{ backgroundColor: 'var(--studio-tile)', color: 'var(--studio-ink-secondary)' }}
          >
            {audio.usagePermitted ? 'Reuse permitted by creator' : (
              <>
                <Lock className="h-3 w-3" /> Reuse restricted
              </>
            )}
          </div>
        </div>
      </div>

      <button
        type="button"
        disabled={saving}
        onClick={onToggleSave}
        className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[14px] text-[14px] font-semibold transition active:scale-[0.98] disabled:opacity-50"
        style={{
          backgroundColor: audio.savedByViewer ? 'var(--studio-tile)' : 'var(--fc-share-bg)',
          color: audio.savedByViewer ? 'var(--studio-ink)' : 'var(--fc-share-ink)',
        }}
      >
        <Bookmark className={`h-4 w-4 ${audio.savedByViewer ? 'fill-current' : ''}`} />
        {audio.savedByViewer ? 'Saved in My audio' : 'Add to my audio'}
      </button>

      <p className="text-[12px] leading-relaxed" style={{ color: 'var(--studio-ink-muted)' }}>
        STYLIQ currently supports original creator audio only. Saving audio does not grant commercial licensing or ownership, and reuse permissions are re-checked before publishing.
      </p>
    </div>
  );
}
