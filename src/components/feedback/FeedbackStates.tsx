import React from 'react';
import { AlertTriangle, RefreshCw, WifiOff, X } from 'lucide-react';
import { useAppStore } from '@/stores/appStore';
import { t } from '@/lib/i18n';
import { Button } from '@/components/ui/Primitives';

export function PostSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="animate-pulse overflow-hidden rounded-[20px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4"
    >
      <div className="mb-3 flex items-center gap-3">
        <div className="h-10 w-10 rounded-full bg-[var(--bg-subtle)]" />
        <div className="space-y-2">
          <div className="h-3.5 w-32 rounded bg-[var(--bg-subtle)]" />
          <div className="h-3 w-20 rounded bg-[var(--bg-subtle)]" />
        </div>
      </div>
      <div className="aspect-[4/5] w-full rounded-[14px] bg-[var(--bg-secondary)]" />
      <div className="mt-3 flex gap-2">
        <div className="h-9 w-20 rounded-full bg-[var(--bg-subtle)]" />
        <div className="h-9 w-16 rounded-full bg-[var(--bg-subtle)]" />
      </div>
      <div className="mt-3 space-y-2">
        <div className="h-3 w-5/6 rounded bg-[var(--bg-subtle)]" />
        <div className="h-3 w-2/3 rounded bg-[var(--bg-subtle)]" />
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-6 py-10 text-center">
      <h3 className="text-base font-semibold text-[var(--text-primary)]">{title}</h3>
      <p className="mx-auto mt-1.5 max-w-sm text-sm text-[var(--text-secondary)]">{description}</p>
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title,
  message,
  onRetry,
}: {
  title: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-[var(--radius-lg)] border border-[var(--status-error)]/30 bg-[var(--status-error-bg)] p-5 text-[var(--status-error)]"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
        <div className="flex-1">
          <h3 className="text-sm font-semibold">{title}</h3>
          <p className="mt-1 text-sm opacity-90">{message}</p>
          {onRetry ? (
            <div className="mt-3">
              <Button variant="secondary" size="sm" onClick={onRetry}>
                <RefreshCw className="h-4 w-4" />
                Retry
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function OfflineBanner() {
  const isOffline = useAppStore((s) => s.isOffline);
  const language = useAppStore((s) => s.language);

  if (!isOffline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center justify-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--status-warning-bg)] px-4 py-2 text-xs font-medium text-[var(--status-warning)]"
    >
      <WifiOff className="h-4 w-4 shrink-0" />
      <span>{t(language, 'offlineBanner')}</span>
    </div>
  );
}

export function ToastRegion() {
  const toasts = useAppStore((s) => s.toasts);
  const dismissToast = useAppStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-20 right-4 z-[var(--z-toast)] flex max-w-sm flex-col gap-2 md:bottom-6"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className="pointer-events-auto flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3 text-sm text-[var(--text-primary)] shadow-[var(--shadow-md)]"
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss notification"
            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
