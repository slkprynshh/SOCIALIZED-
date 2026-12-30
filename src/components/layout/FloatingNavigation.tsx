import { NavLink, useLocation } from 'react-router-dom';
import { Compass, Film, Home, User } from 'lucide-react';
import { t } from '@/lib/i18n';
import { useAppStore } from '@/stores/appStore';
import { CreateButton } from '@/components/ui/CreateButton';

export function FloatingNavigation() {
  const language = useAppStore((s) => s.language);
  const setCreateModalOpen = useAppStore((s) => s.setCreateModalOpen);
  const location = useLocation();

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-[52px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
      isActive
        ? 'text-[var(--text-primary)]'
        : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
    }`;

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="safe-bottom glass-surface fixed inset-x-0 bottom-0 z-[var(--z-nav)] border-t border-[var(--border-subtle)] md:hidden"
    >
      <div className="mx-auto grid max-w-[680px] grid-cols-5 items-center px-2 pt-1">
        <NavLink
          to="/"
          end
          onClick={() => {
            if (location.pathname === '/') {
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }}
          className={linkClass}
        >
          {({ isActive }) => (
            <>
              <Home className={`h-[21px] w-[21px] ${isActive ? 'stroke-[2.2]' : 'stroke-[1.6]'}`} />
              <span className="max-w-full truncate">{t(language, 'navHome')}</span>
            </>
          )}
        </NavLink>

        <NavLink to="/explore" className={linkClass}>
          {({ isActive }) => (
            <>
              <Compass className={`h-[21px] w-[21px] ${isActive ? 'stroke-[2.2]' : 'stroke-[1.6]'}`} />
              <span className="max-w-full truncate">{t(language, 'navExplore')}</span>
            </>
          )}
        </NavLink>

        <div className="flex min-h-[52px] flex-col items-center justify-center">
          <CreateButton
            label={t(language, 'navCreate')}
            size="lg"
            onClick={() => setCreateModalOpen(true)}
          />
        </div>

        <NavLink to="/motion" className={linkClass}>
          {({ isActive }) => (
            <>
              <Film className={`h-[21px] w-[21px] ${isActive ? 'stroke-[2.2]' : 'stroke-[1.6]'}`} />
              <span className="max-w-full truncate">{t(language, 'navMotion')}</span>
            </>
          )}
        </NavLink>

        <NavLink to="/profile" className={linkClass}>
          {({ isActive }) => (
            <>
              <User className={`h-[21px] w-[21px] ${isActive ? 'stroke-[2.2]' : 'stroke-[1.6]'}`} />
              <span className="max-w-full truncate">{t(language, 'navProfile')}</span>
            </>
          )}
        </NavLink>
      </div>
    </nav>
  );
}
