import React from 'react';

interface EngagementPillProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  tone?: 'default' | 'like' | 'gold';
  children: React.ReactNode;
}

export function EngagementPill({
  active = false,
  tone = 'default',
  className = '',
  children,
  type = 'button',
  ...props
}: EngagementPillProps) {
  let stateClass =
    'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]';

  if (active && tone === 'like') {
    stateClass = 'bg-[rgba(239,68,68,0.14)] text-[var(--status-like)]';
  } else if (active && tone === 'gold') {
    stateClass = 'bg-[var(--accent-primary-subtle)] text-[var(--accent-primary)]';
  }

  return (
    <button
      type={type}
      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-3 text-[13px] font-medium transition-all duration-150 active:scale-95 ${stateClass} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
