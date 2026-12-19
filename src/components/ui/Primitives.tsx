import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
  loading?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className = '',
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 font-medium transition-all duration-200 ease-out active:scale-[0.98] rounded-[var(--radius-md)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';
  const sizes = {
    sm: 'min-h-[38px] px-3 py-1.5 text-sm',
    md: 'min-h-[44px] px-4 py-2 text-sm',
  };
  const variants = {
    primary:
      'bg-[var(--accent-fill)] text-[var(--accent-fill-ink)] hover:bg-[var(--accent-fill-hover)]',
    secondary:
      'bg-[var(--bg-subtle)] text-[var(--text-primary)] border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]',
    ghost:
      'bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]',
    danger:
      'bg-[var(--status-error-fill)] text-white hover:opacity-90',
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}
      {...props}
    >
      {loading ? (
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      ) : null}
      {children}
    </button>
  );
}

interface AvatarProps {
  src: string | null;
  name: string;
  size?: 'sm' | 'md' | 'lg';
}

export function Avatar({ src, name, size = 'md' }: AvatarProps) {
  const sizes = {
    sm: 'h-8 w-8 text-xs',
    md: 'h-10 w-10 text-sm',
    lg: 'h-20 w-20 text-xl',
  };
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  if (src) {
    return (
      <img
        src={src}
        alt={`${name} avatar`}
        className={`${sizes[size]} shrink-0 rounded-full border border-[var(--border-subtle)] object-cover`}
        loading="lazy"
      />
    );
  }

  return (
    <div
      aria-label={`${name} avatar`}
      className={`${sizes[size]} flex shrink-0 items-center justify-center rounded-full bg-[var(--accent-primary-subtle)] font-semibold text-[var(--accent-primary)]`}
    >
      {initials || 'PX'}
    </div>
  );
}

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: React.ReactNode;
  tone?: 'neutral' | 'accent' | 'success' | 'warning';
}) {
  const tones = {
    neutral: 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
    accent: 'bg-[var(--accent-primary-subtle)] text-[var(--accent-primary)] border-transparent',
    success: 'bg-[var(--status-success-bg)] text-[var(--status-success)] border-transparent',
    warning: 'bg-[var(--status-warning-bg)] text-[var(--status-warning)] border-transparent',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rain-glass-card rounded-[var(--radius-lg)] border border-[var(--border-subtle)] shadow-[var(--shadow-xs)] ${className}`}
    >
      {children}
    </div>
  );
}
