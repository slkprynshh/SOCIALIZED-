import React from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Compass,
  Film,
  Home,
  PlusSquare,
  Settings,
  ShieldCheck,
  User,
  Wifi,
} from 'lucide-react';
import { isMockBackend } from '@/config/env';
import { t, type TranslationKey } from '@/lib/i18n';
import { useAppStore } from '@/stores/appStore';
import { OfflineBanner, ToastRegion } from '@/components/feedback/FeedbackStates';
import { FloatingNavigation } from '@/components/layout/FloatingNavigation';
import { CreateButton } from '@/components/ui/CreateButton';

interface NavItem {
  to: string;
  labelKey: TranslationKey;
  icon: React.ComponentType<{ className?: string }>;
}

const PRIMARY_NAV: NavItem[] = [
  { to: '/', labelKey: 'navHome', icon: Home },
  { to: '/explore', labelKey: 'navExplore', icon: Compass },
  { to: '/create', labelKey: 'navCreate', icon: PlusSquare },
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
  const dataSaver = useAppStore((s) => s.dataSaver);
  const setDataSaver = useAppStore((s) => s.setDataSaver);
  const location = useLocation();
  const isHomeRoute = location.pathname === '/';
  const isMotionRoute = location.pathname.startsWith('/motion');

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)]">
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
          <span className="inline-block h-2 w-2 rounded-full bg-[var(--accent-primary)]" />
          <span>{t(language, 'mockModeBadge')}</span>
        </div>
      ) : null}

      {/* Mobile Top Header for secondary routes (Home & Motion provide their own cinematic headers) */}
      {!isHomeRoute && !isMotionRoute ? (
        <header className="safe-top glass-surface sticky top-0 z-[var(--z-sticky)] flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5 md:hidden">
          <NavLink to="/" className="flex items-center gap-2">
            <span className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
              {t(language, 'appName')}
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
                    : 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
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
                    : 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                }`
              }
            >
              <Settings className="h-[18px] w-[18px]" />
            </NavLink>
          </div>
        </header>
      ) : null}

      <div className="mx-auto flex max-w-7xl">
        {/* Adaptive Tablet Rail & Desktop Sidebar */}
        <aside
          aria-label="Primary navigation"
          className="sticky top-0 hidden h-dvh shrink-0 flex-col justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3 md:flex md:w-20 lg:w-64 lg:p-5"
        >
          <div className="space-y-6">
            <NavLink
              to="/"
              className="flex items-center justify-center gap-2.5 px-2 py-1 lg:justify-start"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-card)] text-base font-bold text-[var(--accent-primary)]">
                s.
              </span>
              <div className="hidden lg:block">
                <div className="text-[20px] font-bold leading-none tracking-[-0.03em] text-[var(--text-primary)]">
                  styliq<span className="text-[var(--accent-primary)]">.</span>
                </div>
                <div className="mt-1 text-[11px] text-[var(--text-muted)]">Life deserves to be shared.</div>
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
                      `flex min-h-[44px] items-center justify-center gap-3 rounded-[var(--radius-md)] px-3 py-2 text-sm font-medium transition-colors lg:justify-start ${
                        isActive
                          ? 'bg-[var(--accent-primary-subtle)] text-[var(--accent-primary)]'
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

            <div className="hidden justify-start px-2 lg:flex">
              <div className="flex items-center gap-3">
                <CreateButton to="/create" label="Quick create" size="md" />
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  New post or Motion
                </span>
              </div>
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
                        `flex min-h-[44px] items-center justify-center gap-3 rounded-[var(--radius-md)] px-3 py-2 text-sm font-medium transition-colors lg:justify-start ${
                          isActive
                            ? 'bg-[var(--accent-primary-subtle)] text-[var(--accent-primary)]'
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

          <div className="hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 text-xs text-[var(--text-secondary)] lg:block">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
              <ShieldCheck className="h-4 w-4 text-[var(--accent-primary)]" />
              <span>Authentic Media</span>
            </div>
            <p className="mt-1 leading-relaxed text-[var(--text-muted)]">
              Natural skin tones & proportions preserved. GPS metadata stripped automatically.
            </p>
          </div>
        </aside>

        {/* Centered Primary Content */}
        <main
          id="main-content"
          tabIndex={-1}
          className={`min-w-0 flex-1 ${
            isMotionRoute
              ? 'px-0 pb-0 md:px-6 md:py-4'
              : isHomeRoute
                ? 'px-0 pb-24 pt-1 sm:px-4 md:pb-12 md:pt-4 lg:px-8'
                : 'px-4 pb-24 pt-2 sm:px-6 md:pb-12 md:pt-4 lg:px-8'
          }`}
        >
          <div className={isMotionRoute ? 'mx-auto max-w-md md:max-w-lg' : 'mx-auto max-w-[540px]'}>
            <Outlet />
          </div>
        </main>

        {/* Contextual Desktop Right Panel */}
        {!isMotionRoute ? (
          <aside
            aria-label="Contextual controls and community guardrails"
            className="hidden w-72 shrink-0 space-y-4 border-l border-[var(--border-subtle)] bg-[var(--bg-secondary)]/50 p-5 xl:block"
          >
            <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Wifi className="h-4 w-4 text-[var(--accent-primary)]" />
                  <span>{t(language, 'dataSaverLabel')}</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={dataSaver}
                  aria-label="Toggle data-saver mode"
                  onClick={() => setDataSaver(!dataSaver)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                    dataSaver ? 'bg-[var(--accent-fill)]' : 'bg-[var(--border-strong)]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      dataSaver ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
                Pauses Motion autoplay and lowers preloading on slower cellular connections.
              </p>
            </div>

            <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 text-xs text-[var(--text-secondary)]">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Feed Transparency
              </h2>
              <ul className="mt-2 space-y-1.5 text-[var(--text-muted)]">
                <li>• Chronological Following always one tap away.</li>
                <li>• Safety & privacy filters run before ranking.</li>
                <li>• Zero bias by device cost or appearance.</li>
              </ul>
              <NavLink
                to="/settings"
                className="mt-3 inline-block font-medium text-[var(--accent-primary)] hover:underline"
              >
                Recommendations & DPDP Privacy →
              </NavLink>
            </div>
          </aside>
        ) : null}
      </div>

      {/* Floating Bottom Navigation (Mobile — hidden during immersive Motion playback) */}
      {!isMotionRoute ? <FloatingNavigation /> : null}

      <ToastRegion />
    </div>
  );
}
