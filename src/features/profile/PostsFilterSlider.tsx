import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { StyliqPillar } from '@/contracts';
import { PILLAR_ITEMS, getPillarLabel } from '@/features/home/pillars';

interface PostsFilterSliderProps {
  open: boolean;
  onClose: () => void;
  containerRef: React.RefObject<HTMLDivElement | null>;
  activeCategory: StyliqPillar | null;
  totalCount: number;
  categoryCounts: Record<StyliqPillar, number>;
  onSelectCategory: (pillar: StyliqPillar | null) => void;
}

export function PostsFilterSlider({
  open,
  onClose,
  containerRef,
  activeCategory,
  totalCount,
  categoryCounts,
  onSelectCategory,
}: PostsFilterSliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose, containerRef]);

  function scrollTrack(delta: number) {
    trackRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  }

  return (
    <div
      aria-hidden={!open}
      className={`grid transition-[grid-template-rows,opacity] duration-250 ease-out ${
        open ? 'grid-rows-[1fr] opacity-100' : 'pointer-events-none grid-rows-[0fr] opacity-0'
      }`}
    >
      <div className="overflow-hidden">
        <div
          id="profile-posts-slider"
          role="region"
          aria-label="Posts category filter"
          className="mt-2.5 space-y-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 shadow-[0_2px_10px_rgba(0,0,0,0.03)]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Categories
            </span>
            <div className="flex items-center gap-1.5">
              {activeCategory ? (
                <button
                  type="button"
                  tabIndex={open ? 0 : -1}
                  onClick={() => onSelectCategory(null)}
                  aria-label={`Clear ${getPillarLabel(activeCategory)} filter`}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                >
                  <span>Clear ({getPillarLabel(activeCategory)})</span>
                  <X className="h-3 w-3" />
                </button>
              ) : null}
              <div className="hidden items-center gap-1 sm:flex">
                <button
                  type="button"
                  tabIndex={open ? 0 : -1}
                  onClick={() => scrollTrack(-180)}
                  aria-label="Scroll categories left"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-secondary)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  tabIndex={open ? 0 : -1}
                  onClick={() => scrollTrack(180)}
                  aria-label="Scroll categories right"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-secondary)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div
            ref={trackRef}
            role="group"
            aria-label="Filter posts by category"
            className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar"
          >
            <button
              type="button"
              tabIndex={open ? 0 : -1}
              aria-pressed={activeCategory === null}
              onClick={() => onSelectCategory(null)}
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full border px-4 text-xs font-semibold transition ${
                activeCategory === null
                  ? 'border-[var(--accent-fill)] bg-[var(--accent-fill)] text-[var(--accent-fill-ink)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>All Posts</span>
              <span
                className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] ${
                  activeCategory === null
                    ? 'bg-white/20 text-[var(--accent-fill-ink)]'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                }`}
              >
                {totalCount}
              </span>
            </button>

            {PILLAR_ITEMS.map((item) => {
              const selected = activeCategory === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  tabIndex={open ? 0 : -1}
                  aria-pressed={selected}
                  onClick={() => onSelectCategory(item.id)}
                  className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full border px-4 text-xs font-semibold transition ${
                    selected
                      ? 'border-[var(--accent-fill)] bg-[var(--accent-fill)] text-[var(--accent-fill-ink)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span>{item.label}</span>
                  <span
                    className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] ${
                      selected
                        ? 'bg-white/20 text-[var(--accent-fill-ink)]'
                        : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                    }`}
                  >
                    {categoryCounts[item.id]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
