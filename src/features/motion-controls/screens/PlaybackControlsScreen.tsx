import type { PlaybackSpeed, VideoQuality } from '@/contracts';
import { PostSettingSwitch } from '@/features/post-studio/components/PostSettingSwitch';

const SPEEDS: Array<{ value: PlaybackSpeed; label: string }> = [
  { value: 0.5, label: '0.5×' },
  { value: 0.75, label: '0.75×' },
  { value: 1, label: '1×' },
  { value: 1.25, label: '1.25×' },
  { value: 1.5, label: '1.5×' },
  { value: 2, label: '2×' },
];

export function PlaybackControlsScreen({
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
}: {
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
}) {
  return (
    <div className="space-y-4">
      {/* Playback Speed */}
      <div
        className="space-y-2.5 rounded-[18px] border p-4"
        style={{ backgroundColor: 'var(--studio-card)', borderColor: 'var(--studio-border)' }}
      >
        <div className="text-[14px] font-semibold">Playback speed</div>
        <div role="radiogroup" aria-label="Playback speed" className="grid grid-cols-3 gap-2">
          {SPEEDS.map((opt) => {
            const active = speed === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onChangeSpeed(opt.value)}
                className="min-h-[42px] rounded-[12px] border text-[13px] font-semibold tabular-nums transition active:scale-[0.97]"
                style={{
                  backgroundColor: active ? 'var(--fc-share-bg)' : 'var(--studio-tile)',
                  borderColor: active ? 'var(--fc-share-bg)' : 'var(--studio-border)',
                  color: active ? 'var(--fc-share-ink)' : 'var(--studio-ink)',
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Video Quality (Only genuinely available adaptive options — never fake HD labels) */}
      <div
        className="space-y-2.5 rounded-[18px] border p-4"
        style={{ backgroundColor: 'var(--studio-card)', borderColor: 'var(--studio-border)' }}
      >
        <div className="text-[14px] font-semibold">Video quality</div>
        <div role="radiogroup" aria-label="Video quality" className="grid grid-cols-2 gap-2">
          <button
            type="button"
            role="radio"
            aria-checked={quality === 'auto'}
            onClick={() => onChangeQuality('auto')}
            className="min-h-[46px] rounded-[12px] border px-3 text-left text-[13px] font-medium transition"
            style={{
              backgroundColor: quality === 'auto' ? 'var(--studio-ink)' : 'var(--studio-tile)',
              borderColor: quality === 'auto' ? 'var(--studio-ink)' : 'var(--studio-border)',
              color: quality === 'auto' ? 'var(--studio-sheet)' : 'var(--studio-ink)',
            }}
          >
            <div className="font-semibold">Auto</div>
            <div className="text-[11px] opacity-80">Recommended</div>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={quality === 'data-saver'}
            onClick={() => onChangeQuality('data-saver')}
            className="min-h-[46px] rounded-[12px] border px-3 text-left text-[13px] font-medium transition"
            style={{
              backgroundColor: quality === 'data-saver' ? 'var(--studio-ink)' : 'var(--studio-tile)',
              borderColor: quality === 'data-saver' ? 'var(--studio-ink)' : 'var(--studio-border)',
              color: quality === 'data-saver' ? 'var(--studio-sheet)' : 'var(--studio-ink)',
            }}
          >
            <div className="font-semibold">Data saver</div>
            <div className="text-[11px] opacity-80">Lower preload</div>
          </button>
        </div>
        <p className="text-[11px]" style={{ color: 'var(--studio-ink-muted)' }}>
          Specific fixed resolutions appear only when encoded renditions are available.
        </p>
      </div>

      {/* Loop, Captions & Data Saver toggles */}
      <div
        className="overflow-hidden rounded-[18px] border px-4 py-1"
        style={{ backgroundColor: 'var(--studio-card)', borderColor: 'var(--studio-border)' }}
      >
        <div className="flex min-h-[64px] items-center justify-between gap-3 py-2">
          <div>
            <div className="text-[14px] font-medium">Loop video</div>
            <div className="text-[12px]" style={{ color: 'var(--studio-ink-secondary)' }}>
              Repeat this Motion clip after completion.
            </div>
          </div>
          <PostSettingSwitch checked={loop} label="Loop video" onChange={onToggleLoop} />
        </div>

        <div
          className="flex min-h-[64px] items-center justify-between gap-3 py-2"
          style={{ borderTop: '1px solid var(--studio-divider)' }}
        >
          <div>
            <div className="text-[14px] font-medium">Captions</div>
            <div className="text-[12px]" style={{ color: 'var(--studio-ink-secondary)' }}>
              {hasCaptions
                ? 'Display creator-provided captions.'
                : 'No captions available for this clip.'}
            </div>
          </div>
          <PostSettingSwitch
            checked={hasCaptions ? showCaptions : false}
            disabled={!hasCaptions}
            label="Captions"
            onChange={onToggleCaptions}
          />
        </div>

        <div
          className="flex min-h-[64px] items-center justify-between gap-3 py-2"
          style={{ borderTop: '1px solid var(--studio-divider)' }}
        >
          <div>
            <div className="text-[14px] font-medium">Data saver mode</div>
            <div className="text-[12px]" style={{ color: 'var(--studio-ink-secondary)' }}>
              Pause autoplay and reduce buffering on cellular networks.
            </div>
          </div>
          <PostSettingSwitch
            checked={dataSaver}
            label="Data saver mode"
            onChange={onToggleDataSaver}
          />
        </div>
      </div>
    </div>
  );
}
