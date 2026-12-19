import { NavLink } from 'react-router-dom';
import { Plus } from 'lucide-react';

export function CreateButton({
  to = '/create',
  label = 'Create post',
  size = 'md',
}: {
  to?: string;
  label?: string;
  size?: 'md' | 'lg';
}) {
  const dims = size === 'lg' ? 'h-10 w-10' : 'h-9 w-9';

  return (
    <NavLink
      to={to}
      aria-label={label}
      className={`inline-flex ${dims} items-center justify-center rounded-[12px] border border-[var(--create-orb-ring)] transition-transform duration-150 ease-out active:scale-95`}
      style={{
        background: 'var(--create-orb-bg)',
        color: 'var(--create-orb-ink)',
      }}
    >
      <Plus className="h-5 w-5 stroke-[2.2]" />
    </NavLink>
  );
}
