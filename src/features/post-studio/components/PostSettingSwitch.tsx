interface PostSettingSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}

export function PostSettingSwitch({
  checked,
  onChange,
  label,
  disabled = false,
}: PostSettingSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="inline-flex min-h-[44px] min-w-[46px] shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--studio-accent)] disabled:opacity-50"
    >
      <span
        aria-hidden="true"
        className="relative inline-flex h-[26px] w-[46px] items-center rounded-full transition-colors duration-150 ease-out"
        style={{
          backgroundColor: checked ? 'var(--studio-accent)' : 'var(--studio-switch-off)',
        }}
      >
        <span
          className="h-[20px] w-[20px] rounded-full shadow-sm transition-transform duration-150 ease-out"
          style={{
            backgroundColor: 'var(--studio-switch-thumb)',
            transform: checked ? 'translateX(23px)' : 'translateX(3px)',
          }}
        />
      </span>
    </button>
  );
}
