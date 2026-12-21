import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Check, ChevronDown, RotateCcw, ArrowLeftRight } from 'lucide-react';
import type { PostItem, StyliqPillar } from '@/contracts';
import {
  PILLAR_ITEMS,
  getDefaultCategoryForPillar,
  getPillarLabel,
  getPostPillar,
} from '@/features/home/pillars';
import { projectXService } from '@/services/projectXService';
import { useAppStore } from '@/stores/appStore';

interface CategoryMenuButtonProps {
  post: PostItem;
  isOwner: boolean;
  onFilterCategory?: (pillar: StyliqPillar | null) => void;
  onCategoryChanged?: (nextPillar: StyliqPillar) => void;
}

export function CategoryMenuButton({
  post,
  isOwner,
  onFilterCategory,
  onCategoryChanged,
}: CategoryMenuButtonProps) {
  const activeUserId = useAppStore((s) => s.activeUserId);
  const pushToast = useAppStore((s) => s.pushToast);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [open, setOpen] = useState(false);
  const [showSwitch, setShowSwitch] = useState(false);
  const [saving, setSaving] = useState(false);

  const menuId = useId();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const currentPillar = getPostPillar(post);
  const currentLabel = getPillarLabel(currentPillar);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
        setShowSwitch(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        setShowSwitch(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  function focusMenuItem(index: number) {
    const items = menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]');
    if (!items || items.length === 0) return;
    const wrapped = (index + items.length) % items.length;
    items[wrapped]?.focus();
  }

  function handleMenuKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [],
    );
    if (items.length === 0) return;
    e.preventDefault();
    const currentIdx = items.indexOf(document.activeElement as HTMLButtonElement);
    focusMenuItem(e.key === 'ArrowDown' ? currentIdx + 1 : currentIdx - 1);
  }

  function handleViewCategory() {
    setOpen(false);
    setShowSwitch(false);
    if (onFilterCategory) {
      onFilterCategory(currentPillar);
      return;
    }
    const base = isOwner ? '/profile' : `/u/${post.author.username}`;
    navigate(`${base}?category=${currentPillar}`);
  }

  function handleResetFilter() {
    setOpen(false);
    setShowSwitch(false);
    if (onFilterCategory) {
      onFilterCategory(null);
      return;
    }
    const base = isOwner ? '/profile' : `/u/${post.author.username}`;
    navigate(base);
  }

  async function handleSwitchCategory(nextPillar: StyliqPillar) {
    if (!activeUserId || !isOwner || saving) return;
    if (nextPillar === currentPillar) {
      setOpen(false);
      setShowSwitch(false);
      return;
    }
    setSaving(true);
    try {
      await projectXService.updatePostCategory(
        activeUserId,
        post.id,
        nextPillar,
        getDefaultCategoryForPillar(nextPillar),
      );
      await queryClient.invalidateQueries({ queryKey: ['feed'] });
      await queryClient.invalidateQueries({ queryKey: ['profile'] });
      await queryClient.invalidateQueries({ queryKey: ['explore'] });
      pushToast('success', `Moved to ${getPillarLabel(nextPillar)} ✓`);
      onCategoryChanged?.(nextPillar);
      setOpen(false);
      setShowSwitch(false);
    } catch {
      pushToast('error', 'Could not update post category.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div ref={wrapperRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`${currentLabel} category options`}
        onClick={() => {
          setOpen((v) => !v);
          setShowSwitch(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault();
            setOpen(true);
            window.setTimeout(() => focusMenuItem(0), 0);
          }
        }}
        className="inline-flex min-h-[28px] items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] pl-2.5 pr-1.5 text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--border-focus)]"
      >
        <span>{currentLabel}</span>
        <ChevronDown
          aria-hidden="true"
          className={`h-3.5 w-3.5 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open ? (
        <div
          id={menuId}
          ref={menuRef}
          role="menu"
          aria-label={`${currentLabel} category actions`}
          onKeyDown={handleMenuKeyDown}
          className="absolute right-0 top-[calc(100%+6px)] z-[var(--z-dropdown)] w-60 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 shadow-[var(--shadow-md)]"
        >
          <button
            type="button"
            role="menuitem"
            onClick={handleViewCategory}
            className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-2.5 text-left text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-subtle)] focus-visible:bg-[var(--bg-subtle)] focus-visible:outline-none"
          >
            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
            <span>
              {isOwner
                ? `View all my ${currentLabel} posts`
                : `View @${post.author.username}'s ${currentLabel}`}
            </span>
          </button>

          {isOwner ? (
            <div className="my-0.5">
              <button
                type="button"
                role="menuitem"
                aria-expanded={showSwitch}
                onClick={() => setShowSwitch((s) => !s)}
                className="flex min-h-[38px] w-full items-center justify-between rounded-xl px-2.5 text-left text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-subtle)] focus-visible:bg-[var(--bg-subtle)] focus-visible:outline-none"
              >
                <span className="flex items-center gap-2.5">
                  <ArrowLeftRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                  Switch category…
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-[var(--text-muted)] transition-transform ${showSwitch ? 'rotate-180' : ''}`}
                />
              </button>

              {showSwitch ? (
                <div className="mt-1 space-y-0.5 rounded-xl bg-[var(--bg-canvas)] p-1">
                  {PILLAR_ITEMS.map((item) => {
                    const active = item.id === currentPillar;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        disabled={saving}
                        onClick={() => void handleSwitchCategory(item.id)}
                        className={`flex min-h-[34px] w-full items-center justify-between rounded-lg px-2.5 text-xs transition ${
                          active
                            ? 'bg-[var(--accent-fill)] font-semibold text-[var(--accent-fill-ink)]'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <span>{item.label}</span>
                        {active ? <Check className="h-3.5 w-3.5" /> : null}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="my-1 border-t border-[var(--border-subtle)]" />

          <button
            type="button"
            role="menuitem"
            onClick={handleResetFilter}
            className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-2.5 text-left text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] focus-visible:bg-[var(--bg-subtle)] focus-visible:outline-none"
          >
            <RotateCcw className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
            <span>{isOwner ? 'Reset to all my posts' : `View all @${post.author.username} posts`}</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
