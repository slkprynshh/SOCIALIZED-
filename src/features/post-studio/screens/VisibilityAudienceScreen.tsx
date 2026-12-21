import { Check, EyeOff, Globe, Lock, MapPinOff, Users } from 'lucide-react';
import type { PostSettings, PostVisibility } from '@/contracts';
import { PostSettingSwitch } from '../components/PostSettingSwitch';

const OPTIONS: Array<{
  value: PostVisibility;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    value: 'public',
    label: 'Public',
    description: 'Anyone can view this post according to your account privacy.',
    icon: Globe,
  },
  {
    value: 'followers',
    label: 'Approved followers',
    description: 'Only approved followers can see this post and its media.',
    icon: Users,
  },
  {
    value: 'private',
    label: 'Only me',
    description: 'Hidden from feeds, search, and other profiles.',
    icon: Lock,
  },
];

export function VisibilityAudienceScreen({
  settings,
  pendingKey,
  onSelectVisibility,
  onToggleSetting,
}: {
  settings: PostSettings;
  pendingKey: string | null;
  onSelectVisibility: (v: PostVisibility) => void;
  onToggleSetting: (key: 'hideLocation' | 'hideFromDiscovery', next: boolean) => void;
}) {
  return (
    <div className="space-y-3">
      <div
        role="radiogroup"
        aria-label="Post audience"
        className="overflow-hidden rounded-[18px] border px-4 py-1"
        style={{
          backgroundColor: 'var(--studio-card)',
          borderColor: 'var(--studio-border)',
        }}
      >
        {OPTIONS.map((opt, idx) => {
          const Icon = opt.icon;
          const selected = settings.visibility === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={pendingKey === 'visibility'}
              onClick={() => onSelectVisibility(opt.value)}
              className="flex min-h-[68px] w-full items-center justify-between gap-3 py-2 text-left transition active:opacity-80 disabled:opacity-60"
              style={{
                borderTop: idx === 0 ? 'none' : '1px solid var(--studio-divider)',
              }}
            >
              <div className="flex min-w-0 items-start gap-3">
                <span className="mt-0.5 shrink-0" style={{ color: 'var(--studio-ink)' }}>
                  <Icon className="h-[22px] w-[22px] stroke-[1.7]" />
                </span>
                <div className="min-w-0">
                  <div
                    className="text-[14px] font-medium"
                    style={{ color: 'var(--studio-ink)' }}
                  >
                    {opt.label}
                  </div>
                  <div
                    className="mt-0.5 text-[12px] leading-snug"
                    style={{ color: 'var(--studio-ink-secondary)' }}
                  >
                    {opt.description}
                  </div>
                </div>
              </div>
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
                style={{
                  backgroundColor: selected ? 'var(--studio-accent)' : 'transparent',
                  border: selected ? 'none' : '1.5px solid var(--studio-switch-off)',
                  color: 'var(--studio-accent-ink)',
                }}
              >
                {selected ? <Check className="h-3.5 w-3.5 stroke-[2.5]" /> : null}
              </span>
            </button>
          );
        })}
      </div>

      <div
        className="overflow-hidden rounded-[18px] border px-4 py-1"
        style={{
          backgroundColor: 'var(--studio-card)',
          borderColor: 'var(--studio-border)',
        }}
      >
        <div className="flex min-h-[68px] items-center justify-between gap-3 py-2">
          <div className="flex min-w-0 items-start gap-3">
            <MapPinOff
              className="mt-0.5 h-[20px] w-[20px] shrink-0"
              style={{ color: 'var(--studio-ink)' }}
            />
            <div>
              <div className="text-[14px] font-medium" style={{ color: 'var(--studio-ink)' }}>
                Hide location tag
              </div>
              <div
                className="mt-0.5 text-[12px] leading-snug"
                style={{ color: 'var(--studio-ink-secondary)' }}
              >
                Keep the displayed location visible only to you.
              </div>
            </div>
          </div>
          <PostSettingSwitch
            checked={settings.hideLocation}
            label="Hide location tag"
            disabled={pendingKey === 'hideLocation'}
            onChange={(next) => onToggleSetting('hideLocation', next)}
          />
        </div>

        <div
          className="flex min-h-[68px] items-center justify-between gap-3 py-2"
          style={{ borderTop: '1px solid var(--studio-divider)' }}
        >
          <div className="flex min-w-0 items-start gap-3">
            <EyeOff
              className="mt-0.5 h-[20px] w-[20px] shrink-0"
              style={{ color: 'var(--studio-ink)' }}
            />
            <div>
              <div className="text-[14px] font-medium" style={{ color: 'var(--studio-ink)' }}>
                Hide from Explore search
              </div>
              <div
                className="mt-0.5 text-[12px] leading-snug"
                style={{ color: 'var(--studio-ink-secondary)' }}
              >
                Limit discovery to your followers and profile grid.
              </div>
            </div>
          </div>
          <PostSettingSwitch
            checked={settings.hideFromDiscovery}
            label="Hide from Explore search"
            disabled={pendingKey === 'hideFromDiscovery'}
            onChange={(next) => onToggleSetting('hideFromDiscovery', next)}
          />
        </div>
      </div>
    </div>
  );
}
