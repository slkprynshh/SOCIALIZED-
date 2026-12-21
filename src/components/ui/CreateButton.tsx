import { NavLink } from 'react-router-dom';
import { Plus } from 'lucide-react';

export function CreateButton({
  to = '/create',
  label = 'Create post',
  size = 'md',
  onClick,
}: {
  to?: string;
  label?: string;
  size?: 'md' | 'lg';
  onClick?: () => void;
}) {
  const dims = size === 'lg' ? 'h-10 w-10' : 'h-9 w-9';
  const className = `inline-flex ${dims} items-center justify-center rounded-full border border-[var(--create-orb-ring)] shadow-[var(--shadow-sm)] transition-transform duration-150 ease-out active:scale-95`;
  const style = {
    background: 'var(--create-orb-bg)',
    color: 'var(--create-orb-ink)',
  };

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        className={className}
        style={style}
      >
        <Plus className="h-5 w-5 stroke-[2.2]" />
      </button>
    );
  }

  return (
    <NavLink to={to} aria-label={label} className={className} style={style}>
      <Plus className="h-5 w-5 stroke-[2.2]" />
    </NavLink>
  );
}
