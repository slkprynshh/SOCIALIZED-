import { Link } from 'react-router-dom';

export function BrandWordmark({
  to = '/',
  size = 'md',
  onClick,
}: {
  to?: string;
  size?: 'sm' | 'md';
  onClick?: () => void;
}) {
  const sizeClass = size === 'sm' ? 'text-[22px]' : 'text-[26px]';

  return (
    <Link
      to={to}
      onClick={onClick}
      aria-label="styliq. home"
      className={`inline-flex items-baseline font-bold leading-none tracking-[-0.03em] text-[var(--text-primary)] ${sizeClass}`}
    >
      <span>styliq</span>
      <span className="text-[var(--accent-primary)]">.</span>
    </Link>
  );
}
