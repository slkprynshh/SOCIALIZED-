import { useState } from 'react';
import { Check } from 'lucide-react';
import type { PostItem, StyliqPillar } from '@/contracts';
import {
  PILLAR_ITEMS,
  getDefaultCategoryForPillar,
  getPostPillar,
} from '@/features/home/pillars';

export function EditPostScreen({
  post,
  saving,
  onSave,
}: {
  post: PostItem;
  saving: boolean;
  onSave: (patch: {
    caption: string;
    locationLabel: string | null;
    altText: string;
    pillar: StyliqPillar;
    category: PostItem['category'];
  }) => void;
}) {
  const [caption, setCaption] = useState(post.caption);
  const [locationLabel, setLocationLabel] = useState(post.locationLabel ?? '');
  const [altText, setAltText] = useState(post.media[0]?.altText ?? '');
  const [pillar, setPillar] = useState<StyliqPillar>(getPostPillar(post));

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!caption.trim()) return;
        onSave({
          caption: caption.trim(),
          locationLabel: locationLabel.trim() || null,
          altText: altText.trim(),
          pillar,
          category: getDefaultCategoryForPillar(pillar),
        });
      }}
      className="space-y-4"
    >
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label
            htmlFor="studio-edit-caption"
            className="text-[13px] font-medium"
            style={{ color: 'var(--studio-ink)' }}
          >
            Caption
          </label>
          <span className="tabular-nums text-[11px]" style={{ color: 'var(--studio-ink-muted)' }}>
            {caption.length}/1200
          </span>
        </div>
        <textarea
          id="studio-edit-caption"
          rows={4}
          maxLength={1200}
          required
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          className="w-full rounded-[14px] border p-3 text-[14px] leading-relaxed focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)]"
          style={{
            backgroundColor: 'var(--studio-card)',
            borderColor: 'var(--studio-border)',
            color: 'var(--studio-ink)',
          }}
        />
      </div>

      <div>
        <label
          htmlFor="studio-edit-location"
          className="mb-1.5 block text-[13px] font-medium"
          style={{ color: 'var(--studio-ink)' }}
        >
          Location
        </label>
        <input
          id="studio-edit-location"
          type="text"
          maxLength={80}
          value={locationLabel}
          onChange={(e) => setLocationLabel(e.target.value)}
          placeholder="Add or remove displayed location"
          className="min-h-[44px] w-full rounded-[14px] border px-3 text-[14px] focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)]"
          style={{
            backgroundColor: 'var(--studio-card)',
            borderColor: 'var(--studio-border)',
            color: 'var(--studio-ink)',
          }}
        />
      </div>

      <div>
        <label
          htmlFor="studio-edit-alt"
          className="mb-1.5 block text-[13px] font-medium"
          style={{ color: 'var(--studio-ink)' }}
        >
          Accessibility alt text
        </label>
        <input
          id="studio-edit-alt"
          type="text"
          maxLength={300}
          value={altText}
          onChange={(e) => setAltText(e.target.value)}
          placeholder="Describe your photo or video"
          className="min-h-[44px] w-full rounded-[14px] border px-3 text-[14px] focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)]"
          style={{
            backgroundColor: 'var(--studio-card)',
            borderColor: 'var(--studio-border)',
            color: 'var(--studio-ink)',
          }}
        />
      </div>

      <div>
        <span
          className="mb-1.5 block text-[13px] font-medium"
          style={{ color: 'var(--studio-ink)' }}
        >
          Category
        </span>
        <div role="radiogroup" aria-label="Post category" className="grid grid-cols-3 gap-2">
          {PILLAR_ITEMS.map((item) => {
            const active = pillar === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setPillar(item.id)}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] border text-[13px] font-medium transition active:scale-[0.98]"
                style={{
                  backgroundColor: active ? 'var(--studio-accent)' : 'var(--studio-card)',
                  borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                  color: active ? 'var(--studio-accent-ink)' : 'var(--studio-ink)',
                }}
              >
                {active ? <Check className="h-3.5 w-3.5 stroke-[2.5]" /> : null}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <button
        type="submit"
        disabled={saving || !caption.trim()}
        className="min-h-[46px] w-full rounded-[14px] text-[14px] font-semibold transition active:scale-[0.98] disabled:opacity-50"
        style={{
          backgroundColor: 'var(--studio-accent)',
          color: 'var(--studio-accent-ink)',
        }}
      >
        {saving ? 'Saving changes…' : 'Save changes'}
      </button>
    </form>
  );
}
