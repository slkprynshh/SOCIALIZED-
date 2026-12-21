import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { useAppStore } from '@/stores/appStore';
import { CreateComposer } from './CreateComposer';

interface CreatePostModalProps {
  open: boolean;
  onClose: () => void;
}

export function CreatePostModal({ open, onClose }: CreatePostModalProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const createDefaultPillar = useAppStore((s) => s.createDefaultPillar);

  useEffect(() => {
    if (!open) return;
    const prevFocused = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panelRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      prevFocused?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[var(--z-modal)] flex items-end justify-center bg-[var(--bg-scrim)] p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-[var(--shadow-md)] outline-none sm:max-w-xl sm:rounded-2xl"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] px-5 py-3.5 backdrop-blur-md">
          <div>
            <h2 id={titleId} className="text-base font-bold tracking-tight text-[var(--text-primary)]">
              Create Post or Motion
            </h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              Tag a category so it appears in the right styliq. feed.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create dialog"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5">
          <CreateComposer
            inModal
            onClose={onClose}
            initialPillar={createDefaultPillar}
          />
        </div>
      </div>
    </div>
  );
}
