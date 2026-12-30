import React, { Suspense, lazy } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Compass,
  Film,
  Home,
  Plus,
  Settings,
  User,
} from 'lucide-react';
import { isMockBackend } from '@/config/env';
import { t, type TranslationKey } from '@/lib/i18n';
import { useAppStore } from '@/stores/appStore';
import { OfflineBanner, ToastRegion } from '@/components/feedback/FeedbackStates';
import { FloatingNavigation } from '@/components/layout/FloatingNavigation';
const CreatePostModal = lazy(() =>
  import('@/features/create/CreatePostModal').then((m) => ({ default: m.CreatePostModal })),
);

interface NavItem {
  to: string;
  labelKey: TranslationKey;
  icon: React.ComponentType<{ className?: string }>;
}

const PRIMARY_NAV: NavItem[] = [
  { to: '/', labelKey: 'navHome', icon: Home },
  { to: '/explore', labelKey: 'navExplore', icon: Compass },
  { to: '/motion', labelKey: 'navMotion', icon: Film },
  { to: '/profile', labelKey: 'navProfile', icon: User },
];

const SECONDARY_NAV: NavItem[] = [
  { to: '/notifications', labelKey: 'navNotifications', icon: Bell },
  { to: '/insights', labelKey: 'navInsights', icon: BarChart3 },
  { to: '/settings', labelKey: 'navSettings', icon: Settings },
];

export function AppShell() {
  const language = useAppStore((s) => s.language);
  const createModalOpen = useAppStore((s) => s.createModalOpen);
  const setCreateModalOpen = useAppStore((s) => s.setCreateModalOpen);
  const location = useLocation();
  const isHomeRoute = location.pathname === '/';
  const isMotionRoute = location.pathname.startsWith('/motion');

  return (
    <div className="min-h-dvh overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <a
        href="#main-content"
        className="sr-only-focusable fixed left-3 top-3 z-[var(--z-toast)] rounded-[var(--radius-md)] bg-[var(--accent-fill)] px-4 py-2 text-sm font-semibold text-[var(--accent-fill-ink)]"
      >
        {t(language, 'skipToContent')}
      </a>

      <OfflineBanner />

      {isMockBackend ? (
        <div
          role="note"
          className="flex flex-wrap items-center justify-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3 py-1.5 text-xs text-[var(--text-secondary)]"
        >
          <span className="inline-block h-2 w-2 rounded-full bg-[var(--accent-highlight)]" />
          <span>{t(language, 'mockModeBadge')}</span>
        </div>
      ) : null}

      {/* Mobile Top Header for secondary routes (Home & Motion provide their own headers) */}
      {!isHomeRoute && !isMotionRoute ? (
        <header className="safe-top glass-surface sticky top-0 z-[var(--z-sticky)] flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5 md:hidden">
          <NavLink to="/" className="flex items-center gap-2">
            <span className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
              styliq<span className="text-[var(--accent-highlight)]">.</span>
            </span>
          </NavLink>
          <div className="flex items-center gap-1.5">
            <NavLink
              to="/notifications"
              aria-label={t(language, 'navNotifications')}
              className={({ isActive }) =>
                `inline-flex h-[40px] w-[40px] items-center justify-center rounded-full border border-[var(--border-subtle)] ${
                  isActive
                    ? 'bg-[var(--accent-primary-subtle)] text-[var(--accent-primary)]'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                }`
              }
            >
              <Bell className="h-[18px] w-[18px]" />
            </NavLink>
            <NavLink
              to="/settings"
              aria-label={t(language, 'navSettings')}
              className={({ isActive }) =>
                `inline-flex h-[40px] w-[40px] items-center justify-center rounded-full border border-[var(--border-subtle)] ${
                  isActive
                    ? 'bg-[var(--accent-primary-subtle)] text-[var(--accent-primary)]'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                }`
              }
            >
              <Settings className="h-[18px] w-[18px]" />
            </NavLink>
          </div>
        </header>
      ) : null}

      <div className="mx-auto flex max-w-[1280px]">
        {/* Adaptive Tablet Rail & Desktop Sidebar (pure white elevated surface) */}
        <aside
          aria-label="Primary navigation"
          className="sticky top-0 hidden h-dvh shrink-0 flex-col justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3 md:flex md:w-20 lg:w-64 lg:p-5"
        >
          <div className="space-y-6">
            <NavLink
              to="/"
              className="flex items-center justify-center gap-2.5 px-2 py-1 lg:justify-start"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-base font-bold text-[var(--text-primary)]">
                s<span className="text-[var(--accent-highlight)]">.</span>
              </span>
              <div className="hidden lg:block">
                <div className="text-[20px] font-bold leading-none tracking-[-0.03em] text-[var(--text-primary)]">
                  styliq<span className="text-[var(--accent-highlight)]">.</span>
                </div>
                <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                  Life deserves to be shared.
                </div>
              </div>
            </NavLink>

            <nav aria-label="Primary sections" className="space-y-1">
              {PRIMARY_NAV.map((item) => {
                const Icon = item.icon;
                const label = t(language, item.labelKey);
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    aria-label={label}
                    className={({ isActive }) =>
                      `flex min-h-[44px] items-center justify-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors lg:justify-start ${
                        isActive
                          ? 'bg-[var(--accent-primary-subtle)] font-semibold text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                      }`
                    }
                  >
                    <Icon className="h-[19px] w-[19px] shrink-0" />
                    <span className="hidden lg:inline">{label}</span>
                  </NavLink>
                );
              })}
            </nav>

            {/* Single Unmistakable Primary CTA: + Create */}
            <div className="flex justify-center lg:block">
              <button
                type="button"
                onClick={() => setCreateModalOpen(true)}
                aria-label="Create new post or Motion"
                className="inline-flex h-11 w-11 items-center justify-center gap-2 rounded-full bg-[var(--accent-fill)] text-sm font-semibold text-[var(--accent-fill-ink)] shadow-[var(--shadow-sm)] transition-all duration-150 hover:bg-[var(--accent-fill-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--border-focus)] active:scale-[0.98] lg:w-full lg:px-5"
              >
                <Plus className="h-[18px] w-[18px] stroke-[2.4]" />
                <span className="hidden lg:inline">Create</span>
              </button>
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-4">
              <nav aria-label="Account and tools" className="space-y-1">
                {SECONDARY_NAV.map((item) => {
                  const Icon = item.icon;
                  const label = t(language, item.labelKey);
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      aria-label={label}
                      className={({ isActive }) =>
                        `flex min-h-[44px] items-center justify-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors lg:justify-start ${
                          isActive
                            ? 'bg-[var(--accent-primary-subtle)] font-semibold text-[var(--text-primary)]'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                        }`
                      }
                    >
                      <Icon className="h-[19px] w-[19px] shrink-0" />
                      <span className="hidden lg:inline">{label}</span>
                    </NavLink>
                  );
                })}
              </nav>
            </div>
          </div>
        </aside>

        {/* Centered Primary Content — single gutter cadence across all routes */}
        <main
          id="main-content"
          tabIndex={-1}
          className={`min-w-0 flex-1 ${
            isMotionRoute
              ? 'px-0 pb-0 md:px-6 md:py-6 lg:px-8'
              : isHomeRoute
                ? 'px-4 pb-24 pt-0 sm:px-6 md:pb-12 md:pt-0 lg:px-8'
                : 'px-4 pb-24 pt-4 sm:px-6 md:pb-12 md:pt-6 lg:px-8'
          }`}
        >
          <div className={isMotionRoute ? 'mx-auto w-full max-w-[460px]' : 'mx-auto w-full max-w-[680px]'}>
            <Outlet />
          </div>
        </main>
      </div>

      {/* Floating Bottom Navigation (Mobile — hidden during immersive Motion playback) */}
      {!isMotionRoute ? <FloatingNavigation /> : null}

      {createModalOpen ? (
        <Suspense fallback={null}>
          <CreatePostModal open={createModalOpen} onClose={() => setCreateModalOpen(false)} />
        </Suspense>
      ) : null}

      <ToastRegion />
    </div>
  );
}
