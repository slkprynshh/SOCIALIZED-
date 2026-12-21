import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PILLAR_ITEMS, type StyliqPillar } from './pillars';

type ActiveTabKey = StyliqPillar | 'following';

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
  const activeKey: ActiveTabKey = isFollowing ? 'following' : activePillar;

  const containerRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Partial<Record<ActiveTabKey, HTMLButtonElement | null>>>({});
  const [indicator, setIndicator] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  useLayoutEffect(() => {
    const update = () => {
      const container = containerRef.current;
      const activeEl = tabRefs.current[activeKey];
      if (!container || !activeEl) return;
      const cRect = container.getBoundingClientRect();
      const tRect = activeEl.getBoundingClientRect();
      setIndicator({
        left: tRect.left - cRect.left + container.scrollLeft,
        width: tRect.width,
        ready: true,
      });
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [activeKey]);

  useEffect(() => {
    const el = tabRefs.current[activeKey];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    }
  }, [activeKey]);

  return (
    <div className="sticky top-0 z-[var(--z-sticky)] border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] backdrop-blur-md">
      <div
        ref={containerRef}
        role="tablist"
        aria-label="Content pillars and feed mode"
        className="relative flex items-center justify-between gap-2 overflow-x-auto px-3 no-scrollbar sm:px-0"
      >
        <div className="flex items-center gap-6">
          {PILLAR_ITEMS.map((item) => {
            const selected = !isFollowing && activePillar === item.id;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  tabRefs.current[item.id] = el;
                }}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => onSelectPillar(item.id)}
                className={`relative min-h-[48px] shrink-0 whitespace-nowrap text-[14px] transition-colors duration-150 ${
                  selected
                    ? 'font-semibold text-[var(--text-primary)]'
                    : 'font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <button
          ref={(el) => {
            tabRefs.current.following = el;
          }}
          type="button"
          role="tab"
          aria-selected={isFollowing}
          onClick={onToggleFollowing}
          className={`relative min-h-[48px] shrink-0 whitespace-nowrap pl-2 text-[14px] transition-colors duration-150 ${
            isFollowing
              ? 'font-semibold text-[var(--text-primary)]'
              : 'font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          Following
        </button>

        {/* Smooth sliding active-tab underline indicator */}
        {indicator.ready ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-0 h-[2.5px] rounded-full bg-[var(--accent-fill)] transition-[transform,width] duration-200 ease-out"
            style={{
              width: `${indicator.width}px`,
              transform: `translateX(${indicator.left}px)`,
            }}
          />
        ) : null}
      </div>
    </div>
  );
}
