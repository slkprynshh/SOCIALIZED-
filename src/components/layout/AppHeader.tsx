import { NavLink } from 'react-router-dom';
import { Bell, Search } from 'lucide-react';
import { t } from '@/lib/i18n';
import { useAppStore } from '@/stores/appStore';
import { BrandWordmark } from '@/components/ui/BrandWordmark';

export function AppHeader({
  hasUnreadNotifications = false,
  onWordmarkClick,
}: {
  hasUnreadNotifications?: boolean;
  onWordmarkClick?: () => void;
}) {
  const language = useAppStore((s) => s.language);

  return (
    <header className="safe-top -mx-4 flex h-[54px] items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-4 sm:-mx-6 sm:px-6 md:hidden">
      <BrandWordmark to="/" size="md" onClick={onWordmarkClick} />

      <div className="flex items-center gap-1">
        <NavLink
          to="/explore"
          aria-label="Search styliq."
          className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-full text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)] active:scale-95"
        >
          <Search className="h-[20px] w-[20px] stroke-[1.7]" />
        </NavLink>

        {/* Notification bell shown here only on mobile; desktop/tablet shows it in the sidebar */}
        <NavLink
          to="/notifications"
          aria-label={t(language, 'navNotifications')}
          className="relative inline-flex h-[44px] w-[44px] items-center justify-center rounded-full text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)] active:scale-95"
        >
          <Bell className="h-[20px] w-[20px] stroke-[1.7]" />
          {hasUnreadNotifications ? (
            <span
              aria-hidden="true"
              className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-[var(--status-like)] ring-2 ring-[var(--bg-secondary)]"
            />
          ) : null}
        </NavLink>
      </div>
    </header>
  );
}
