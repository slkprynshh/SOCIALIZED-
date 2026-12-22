import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PILLAR_ITEMS, type StyliqPillar } from './pillars';

type ActiveTabKey = StyliqPillar | 'following';

export const CategoryTabs = memo(function CategoryTabs({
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
  const [indicator, setIndicator] = useState<{ left: number; scaleX: number; ready: boolean }>({
    left: 0,
    scaleX: 0,
    ready: false,
  });

  useLayoutEffect(() => {
    const update = () => {
      const container = containerRef.current;
      const activeEl = tabRefs.current[activeKey];
      if (!container || !activeEl) return;
      const cRect = container.getBoundingClientRect();
      const tRect = activeEl.getBoundingClientRect();
      // GPU-only scaleX relative to a 100px base element avoids animating layout width
      setIndicator({
        left: tRect.left - cRect.left + container.scrollLeft,
        scaleX: tRect.width / 100,
        ready: true,
      });
    };
    update();
    window.addEventListener('resize', update, { passive: true });
    return () => window.removeEventListener('resize', update);
  }, [activeKey]);

  useEffect(() => {
    const el = tabRefs.current[activeKey];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    }
  }, [activeKey]);

  return (
    <div className="sticky top-0 z-[var(--z-sticky)] -mx-4 border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] px-4 backdrop-blur-md sm:-mx-6 sm:px-6 md:mx-0 md:px-0">
      <div
        ref={containerRef}
        role="tablist"
        aria-label="Content pillars and feed mode"
        className="horizontal-track relative flex items-center justify-between gap-2 overflow-x-auto no-scrollbar"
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

        {/* GPU-composited active-tab underline (transform-only: translateX + scaleX) */}
        {indicator.ready ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-0 h-[2.5px] w-[100px] origin-left rounded-full bg-[var(--accent-fill)] transition-transform duration-200 ease-out will-change-transform"
            style={{
              transform: `translate3d(${indicator.left}px, 0, 0) scaleX(${indicator.scaleX})`,
            }}
          />
        ) : null}
      </div>
    </div>
  );
});
