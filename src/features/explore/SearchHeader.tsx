import { Search, X } from 'lucide-react';
import type { InterestCategory } from '@/contracts';
import { INTEREST_LABELS } from '@/lib/format';

const CATEGORIES = Object.keys(INTEREST_LABELS) as InterestCategory[];

export function SearchHeader({
  query,
  onQueryChange,
  onSubmit,
  selectedCategory,
  onSelectCategory,
  filter,
  onSelectFilter,
}: {
  query: string;
  onQueryChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  selectedCategory: InterestCategory | 'all';
  onSelectCategory: (cat: InterestCategory | 'all') => void;
  filter: 'all' | 'posts' | 'creators' | 'motion';
  onSelectFilter: (f: 'all' | 'posts' | 'creators' | 'motion') => void;
}) {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[24px] font-semibold tracking-tight text-[var(--text-primary)]">
          Explore
        </h1>
        <p className="mt-0.5 text-[13px] text-[var(--text-muted)]">
          Authentic places, everyday life, fashion & grooming across India.
        </p>
      </div>

      {/* Minimal Search Input */}
      <form onSubmit={onSubmit} role="search" className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Search people, places, hashtags, or GRWM..."
          aria-label="Search Project X"
          className="min-h-[46px] w-full rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] pl-11 pr-10 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:border-[var(--accent-primary)]/60"
        />
        {query ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => onQueryChange('')}
            className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </form>

      {/* Horizontal Interest Categories */}
      <div
        className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5"
        role="group"
        aria-label="Interest categories"
      >
        <button
          type="button"
          aria-pressed={selectedCategory === 'all'}
          onClick={() => onSelectCategory('all')}
          className={`min-h-[36px] shrink-0 rounded-full border px-3.5 text-[12px] font-medium transition-colors ${
            selectedCategory === 'all'
              ? 'border-[var(--accent-primary)]/70 bg-[var(--accent-primary-subtle)] text-[var(--accent-primary)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
          }`}
        >
          All
        </button>
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            aria-pressed={selectedCategory === cat}
            onClick={() => onSelectCategory(cat)}
            className={`min-h-[36px] shrink-0 rounded-full border px-3.5 text-[12px] font-medium transition-colors ${
              selectedCategory === cat
                ? 'border-[var(--accent-primary)]/70 bg-[var(--accent-primary-subtle)] text-[var(--accent-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            {INTEREST_LABELS[cat]}
          </button>
        ))}
      </div>

      {/* Subtle Underline Result Filters */}
      <div className="flex gap-5 border-b border-[var(--border-subtle)]">
        {(['all', 'posts', 'creators', 'motion'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => onSelectFilter(tab)}
            className={`min-h-[38px] border-b-2 text-[13px] font-medium capitalize transition-colors ${
              filter === tab
                ? 'border-[var(--accent-primary)] text-[var(--text-primary)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>
    </div>
  );
}
