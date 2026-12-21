import {
  ChevronRight,
  Heart,
  MessageCircle,
  MessageSquareText,
  Repeat2,
  Share2,
} from 'lucide-react';
import type { PostSettings } from '@/contracts';
import { PostSettingSwitch } from '../components/PostSettingSwitch';

interface InteractionControlsScreenProps {
  settings: PostSettings;
  pendingKey: string | null;
  onToggle: (
    key: 'commentsEnabled' | 'showLikeCount' | 'showShareCount' | 'reuseEnabled',
    next: boolean,
  ) => void;
  onOpenManageComments: () => void;
}

const ROWS: Array<{
  key: 'commentsEnabled' | 'showLikeCount' | 'showShareCount' | 'reuseEnabled';
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    key: 'commentsEnabled',
    title: 'Allow comments',
    description: 'Let people comment on this post.',
    icon: MessageCircle,
  },
  {
    key: 'showLikeCount',
    title: 'Show like count',
    description: 'Display the total number of likes.',
    icon: Heart,
  },
  {
    key: 'showShareCount',
    title: 'Show share count',
    description: 'Display the total number of shares.',
    icon: Share2,
  },
  {
    key: 'reuseEnabled',
    title: 'Allow reuse',
    description: 'Let others create a Motion video from this post.',
    icon: Repeat2,
  },
];

export function InteractionControlsScreen({
  settings,
  pendingKey,
  onToggle,
  onOpenManageComments,
}: InteractionControlsScreenProps) {
  return (
    <div className="space-y-3">
      {/* Grouped 4-row Interaction Settings Card */}
      <div
        className="overflow-hidden rounded-[18px] border px-4 py-1"
        style={{
          backgroundColor: 'var(--studio-card)',
          borderColor: 'var(--studio-border)',
        }}
      >
        {ROWS.map((row, idx) => {
          const Icon = row.icon;
          return (
            <div
              key={row.key}
              className="flex min-h-[72px] items-center justify-between gap-3 py-2"
              style={{
                borderTop: idx === 0 ? 'none' : '1px solid var(--studio-divider)',
              }}
            >
              <div className="flex min-w-0 items-start gap-3">
                <span
                  className="mt-0.5 shrink-0"
                  style={{ color: 'var(--studio-ink)' }}
                >
                  <Icon className="h-[22px] w-[22px] stroke-[1.7]" />
                </span>
                <div className="min-w-0">
                  <div
                    className="text-[14px] font-medium leading-snug"
                    style={{ color: 'var(--studio-ink)' }}
                  >
                    {row.title}
                  </div>
                  <div
                    className="mt-0.5 text-[12px] leading-snug"
                    style={{ color: 'var(--studio-ink-secondary)' }}
                  >
                    {row.description}
                  </div>
                </div>
              </div>

              <PostSettingSwitch
                checked={settings[row.key]}
                label={row.title}
                disabled={pendingKey === row.key}
                onChange={(next) => onToggle(row.key, next)}
              />
            </div>
          );
        })}
      </div>

      {/* Manage Comments Navigation Card */}
      <button
        type="button"
        onClick={onOpenManageComments}
        className="flex min-h-[58px] w-full items-center justify-between gap-3 rounded-[14px] border px-3.5 py-2.5 text-left transition active:scale-[0.99]"
        style={{
          backgroundColor: 'var(--studio-card)',
          borderColor: 'var(--studio-border)',
        }}
      >
        <div className="flex min-w-0 items-center gap-3">
          <MessageSquareText
            className="h-[22px] w-[22px] shrink-0 stroke-[1.7]"
            style={{ color: 'var(--studio-ink)' }}
          />
          <div className="min-w-0">
            <div
              className="text-[14px] font-medium leading-snug"
              style={{ color: 'var(--studio-ink)' }}
            >
              Manage comments
            </div>
            <div
              className="text-[12px] leading-snug"
              style={{ color: 'var(--studio-ink-secondary)' }}
            >
              Review, delete or restrict comments.
            </div>
          </div>
        </div>
        <ChevronRight
          className="h-[18px] w-[18px] shrink-0"
          style={{ color: 'var(--studio-ink-muted)' }}
        />
      </button>
    </div>
  );
}
