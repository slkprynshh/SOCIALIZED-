import { useEffect, useRef } from 'react';
import { Trash2 } from 'lucide-react';

interface PostDeleteDialogProps {
  open: boolean;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function PostDeleteDialog({
  open,
  deleting,
  onCancel,
  onConfirm,
}: PostDeleteDialogProps) {
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    cancelBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget && !deleting) onCancel();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-post-title"
        aria-describedby="delete-post-desc"
        className="w-full max-w-[340px] rounded-[22px] border p-5 shadow-2xl"
        style={{
          backgroundColor: 'var(--studio-sheet)',
          borderColor: 'var(--studio-border)',
          color: 'var(--studio-ink)',
        }}
      >
        <div
          className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-full"
          style={{ backgroundColor: 'var(--studio-danger-bg)', color: 'var(--studio-danger)' }}
        >
          <Trash2 className="h-5 w-5" />
        </div>

        <h3 id="delete-post-title" className="text-[17px] font-semibold">
          Delete this post?
        </h3>
        <p
          id="delete-post-desc"
          className="mt-1.5 text-[13px] leading-relaxed"
          style={{ color: 'var(--studio-ink-secondary)' }}
        >
          This post will be removed from your profile and will no longer be visible to other people.
        </p>

        <div className="mt-5 flex gap-2.5">
          <button
            ref={cancelBtnRef}
            type="button"
            disabled={deleting}
            onClick={onCancel}
            className="min-h-[44px] flex-1 rounded-[12px] text-[14px] font-medium transition active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--studio-tile)',
              color: 'var(--studio-ink)',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={onConfirm}
            className="min-h-[44px] flex-1 rounded-[12px] text-[14px] font-semibold text-white transition active:scale-[0.98] disabled:opacity-60"
            style={{ backgroundColor: '#c62838' }}
          >
            {deleting ? 'Deleting…' : 'Delete post'}
          </button>
        </div>
      </div>
    </div>
  );
}
