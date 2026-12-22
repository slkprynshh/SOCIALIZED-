import { memo, useCallback, useEffect, useRef } from 'react';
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

const CategoryChip = memo(function CategoryChip({
  label,
  count,
  selected,
  open,
  onClick,
}: {
  label: string;
  count: number;
  selected: boolean;
  open: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      tabIndex={open ? 0 : -1}
      aria-pressed={selected}
      onClick={onClick}
      className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full border px-4 text-xs font-semibold transition-colors ${
        selected
          ? 'border-[var(--accent-fill)] bg-[var(--accent-fill)] text-[var(--accent-fill-ink)]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
      }`}
    >
      <span>{label}</span>
      <span
        className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] ${
          selected
            ? 'bg-white/20 text-[var(--accent-fill-ink)]'
            : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
        }`}
      >
        {count}
      </span>
    </button>
  );
});

export const PostsFilterSlider = memo(function PostsFilterSlider({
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

  const scrollTrack = useCallback((delta: number) => {
    trackRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  }, []);

  const handleSelectAll = useCallback(() => {
    onSelectCategory(null);
  }, [onSelectCategory]);

  return (
    <div
      id="profile-posts-slider"
      role="region"
      aria-label="Posts category filter"
      aria-hidden={!open}
      className={`absolute inset-x-0 top-full z-20 mt-2 origin-top transition-[transform,opacity] duration-200 ease-out ${
        open
          ? 'translate-y-0 scale-y-100 opacity-100'
          : 'pointer-events-none -translate-y-2 scale-y-[0.96] opacity-0'
      }`}
    >
      <div className="space-y-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 shadow-[var(--shadow-md)]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
            Categories
          </span>
          <div className="flex items-center gap-1.5">
            {activeCategory ? (
              <button
                type="button"
                tabIndex={open ? 0 : -1}
                onClick={handleSelectAll}
                aria-label={`Clear ${getPillarLabel(activeCategory)} filter`}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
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
                className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                tabIndex={open ? 0 : -1}
                onClick={() => scrollTrack(180)}
                aria-label="Scroll categories right"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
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
          className="horizontal-track flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar"
        >
          <CategoryChip
            label="All Posts"
            count={totalCount}
            selected={activeCategory === null}
            open={open}
            onClick={handleSelectAll}
          />

          {PILLAR_ITEMS.map((item) => (
            <CategoryChip
              key={item.id}
              label={item.label}
              count={categoryCounts[item.id]}
              selected={activeCategory === item.id}
              open={open}
              onClick={() => onSelectCategory(item.id)}
            />
          ))}
        </div>
      </div>
    </div>
  );
});
