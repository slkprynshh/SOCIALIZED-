import { NavLink, useLocation } from 'react-router-dom';
import { t } from '@/lib/i18n';
import { useAppStore } from '@/stores/appStore';
import { CreateButton } from '@/components/ui/CreateButton';
import { PRIMARY_NAV } from '@/components/layout/navConfig';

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
      <div className="mx-auto grid max-w-[680px] grid-cols-6 items-center px-1.5 pt-1">
        {PRIMARY_NAV.slice(0, 2).map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => {
                if (item.to === '/' && location.pathname === '/') {
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }
              }}
              className={linkClass}
            >
              {({ isActive }) => (
                <>
                  <Icon className={`h-[20px] w-[20px] ${isActive ? 'stroke-[2.2]' : 'stroke-[1.6]'}`} />
                  <span className="max-w-full truncate">{item.label}</span>
                </>
              )}
            </NavLink>
          );
        })}

        <div className="flex min-h-[52px] flex-col items-center justify-center">
          <CreateButton
            label={t(language, 'navCreate')}
            size="lg"
            onClick={() => setCreateModalOpen(true)}
          />
        </div>

        {PRIMARY_NAV.slice(2).map((item) => {
          const Icon = item.icon;
          return (
            <NavLink key={item.to} to={item.to} className={linkClass}>
              {({ isActive }) => (
                <>
                  <Icon className={`h-[20px] w-[20px] ${isActive ? 'stroke-[2.2]' : 'stroke-[1.6]'}`} />
                  <span className="max-w-full truncate">{item.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
