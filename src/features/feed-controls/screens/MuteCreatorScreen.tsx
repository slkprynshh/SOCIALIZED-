import { VolumeX } from 'lucide-react';
import type { MuteScope } from '@/contracts';

const MUTE_OPTIONS: Array<{
  scope: MuteScope;
  title: string;
  description: string;
}> = [
  {
    scope: 'posts',
    title: 'Mute posts',
    description: 'Hide photos and carousels from your Home feed.',
  },
  {
    scope: 'motion',
    title: 'Mute Motion videos',
    description: 'Hide short-form videos in Motion and Home.',
  },
  {
    scope: 'all',
    title: 'Mute all content',
    description: 'Stop seeing all posts and videos while staying followed.',
  },
];

export function MuteCreatorScreen({
  username,
  submitting,
  onMute,
}: {
  username: string;
  submitting: boolean;
  onMute: (scope: MuteScope) => void;
}) {
  return (
    <div className="space-y-3">
      <p className="text-[13px] leading-relaxed" style={{ color: 'var(--studio-ink-secondary)' }}>
        Muting @{username} is private, preserves your follow relationship, and can be reversed anytime in Settings → Blocked &amp; Muted Accounts.
      </p>

      <div
        className="overflow-hidden rounded-[20px] border px-3.5 py-1"
        style={{ backgroundColor: 'var(--studio-card)', borderColor: 'var(--studio-border)' }}
      >
        {MUTE_OPTIONS.map((opt, idx) => (
          <button
            key={opt.scope}
            type="button"
            disabled={submitting}
            onClick={() => onMute(opt.scope)}
            className="flex min-h-[64px] w-full items-center gap-3.5 py-2.5 text-left transition active:opacity-80 disabled:opacity-50"
            style={{
              borderTop: idx === 0 ? 'none' : '1px solid var(--studio-divider)',
            }}
          >
            <VolumeX
              className="h-[22px] w-[22px] shrink-0 stroke-[1.75]"
              style={{ color: 'var(--studio-ink)' }}
            />
            <div className="min-w-0">
              <div className="text-[15px] font-medium" style={{ color: 'var(--studio-ink)' }}>
                {opt.title}
              </div>
              <div className="text-[12px]" style={{ color: 'var(--studio-ink-secondary)' }}>
                {opt.description}
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
