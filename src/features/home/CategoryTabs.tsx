import { PILLAR_ITEMS, type StyliqPillar } from './pillars';

export function CategoryTabs({
  activePillar,
  feedMode,
  onSelectPillar,
  onToggleFollowing,
}: {
  activePillar: StyliqPillar;
  feedMode: 'for-you' | 'following';
  onSelectPillar: (pillar: StyliqPillar) => void;
  onToggleFollowing: () => void;
}) {
  const isFollowing = feedMode === 'following';

  return (
    <div
      role="tablist"
      aria-label="Content pillars and feed mode"
      className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-2 sm:px-0"
    >
      <div className="flex items-center gap-5 overflow-x-auto no-scrollbar">
        {PILLAR_ITEMS.map((item) => {
          const selected = !isFollowing && activePillar === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onSelectPillar(item.id)}
              className={`relative min-h-[44px] shrink-0 whitespace-nowrap text-[14px] transition-colors duration-150 ${
                selected
                  ? 'font-semibold text-[var(--text-primary)]'
                  : 'font-normal text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
              }`}
            >
              {item.label}
              {selected ? (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[var(--text-primary)]"
                />
              ) : null}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        role="tab"
        aria-selected={isFollowing}
        onClick={onToggleFollowing}
        className={`relative min-h-[44px] shrink-0 whitespace-nowrap pl-2 text-[13px] transition-colors duration-150 ${
          isFollowing
            ? 'font-semibold text-[var(--accent-primary)]'
            : 'font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]'
        }`}
      >
        Following
        {isFollowing ? (
          <span
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[var(--accent-primary)]"
          />
        ) : null}
      </button>
    </div>
  );
}
