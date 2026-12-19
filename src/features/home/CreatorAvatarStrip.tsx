import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import type { UserProfile } from '@/contracts';
import { Avatar } from '@/components/ui/Primitives';

export function CreatorAvatarStrip({
  currentUser,
  creators,
}: {
  currentUser: UserProfile | null;
  creators: UserProfile[];
}) {
  return (
    <section
      aria-label="Creator discovery"
      className="no-scrollbar flex items-start gap-3.5 overflow-x-auto py-1.5"
    >
      {/* Current User with Gold Create Badge */}
      <Link
        to="/create"
        className="flex shrink-0 flex-col items-center gap-1.5 text-center transition-transform active:scale-95"
      >
        <div className="relative">
          <div className="h-[50px] w-[50px] overflow-hidden rounded-full border border-[var(--border-strong)] p-0.5">
            <div className="h-full w-full overflow-hidden rounded-full">
              <Avatar
                src={currentUser?.avatarUrl ?? null}
                name={currentUser?.displayName ?? 'You'}
                size="md"
              />
            </div>
          </div>
          <span
            aria-hidden="true"
            className="absolute -bottom-0.5 -right-0.5 flex h-[19px] w-[19px] items-center justify-center rounded-full border-2 border-[var(--bg-canvas)] bg-[var(--accent-primary)] text-[#080808]"
          >
            <Plus className="h-3 w-3 stroke-[2.8]" />
          </span>
        </div>
        <span className="max-w-[58px] truncate text-[11px] font-medium text-[var(--text-secondary)]">
          You
        </span>
      </Link>

      {/* Recommended / Followed Creators */}
      {creators.map((creator, index) => (
        <Link
          key={creator.id}
          to={`/u/${creator.username}`}
          className="flex shrink-0 flex-col items-center gap-1.5 text-center transition-transform active:scale-95"
        >
          <div
            className={`h-[50px] w-[50px] overflow-hidden rounded-full p-[2px] ${
              index === 0
                ? 'border border-[var(--accent-primary)]/70'
                : 'border border-[var(--border-subtle)]'
            }`}
          >
            <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-[var(--bg-card)]">
              <Avatar src={creator.avatarUrl} name={creator.displayName} size="md" />
            </div>
          </div>
          <span className="max-w-[60px] truncate text-[11px] text-[var(--text-secondary)]">
            @{creator.username.split('_')[0]}
          </span>
        </Link>
      ))}
    </section>
  );
}
