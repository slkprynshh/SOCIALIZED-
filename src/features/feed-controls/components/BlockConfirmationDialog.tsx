import { useEffect, useRef } from 'react';
import { UserRoundX } from 'lucide-react';

interface BlockConfirmationDialogProps {
  open: boolean;
  username: string;
  blocking: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function BlockConfirmationDialog({
  open,
  username,
  blocking,
  onCancel,
  onConfirm,
}: BlockConfirmationDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !blocking) {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, blocking, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !blocking) onCancel();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="block-dialog-title"
        aria-describedby="block-dialog-desc"
        className="w-full max-w-[360px] rounded-[22px] border p-5 shadow-2xl"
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
          <UserRoundX className="h-5 w-5" />
        </div>

        <h3 id="block-dialog-title" className="text-[20px] font-semibold leading-tight">
          Block @{username}?
        </h3>
        <ul
          id="block-dialog-desc"
          className="mt-2.5 space-y-1.5 text-[13px] leading-relaxed"
          style={{ color: 'var(--studio-ink-secondary)' }}
        >
          <li>• They won&apos;t see your profile, posts, or Motion clips.</li>
          <li>• Existing follow relationships will be removed.</li>
          <li>• Their posts and interactions will be hidden across your feeds.</li>
          <li>• They are not directly notified, and you can unblock anytime in Settings.</li>
        </ul>

        <div className="mt-5 flex gap-2.5">
          <button
            ref={cancelRef}
            type="button"
            disabled={blocking}
            onClick={onCancel}
            className="min-h-[44px] flex-1 rounded-[12px] text-[14px] font-medium transition active:scale-[0.98]"
            style={{ backgroundColor: 'var(--studio-tile)', color: 'var(--studio-ink)' }}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={blocking}
            onClick={onConfirm}
            className="min-h-[44px] flex-1 rounded-[12px] text-[14px] font-semibold text-white transition active:scale-[0.98] disabled:opacity-60"
            style={{ backgroundColor: '#c62838' }}
          >
            {blocking ? 'Blocking…' : 'Block'}
          </button>
        </div>
      </div>
    </div>
  );
}
