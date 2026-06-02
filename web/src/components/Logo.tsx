export function Logo({ size = 28, withText = true }: { size?: number; withText?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <span
        className="grid place-items-center rounded-xl bg-brand text-white"
        style={{ width: size, height: size }}
        aria-hidden
      >
        <svg
          viewBox="0 0 24 24"
          width={size * 0.6}
          height={size * 0.6}
          fill="currentColor"
        >
          <circle cx="7" cy="9" r="2" />
          <circle cx="12" cy="6.5" r="2" />
          <circle cx="17" cy="9" r="2" />
          <path d="M12 11c-3 0-6 2.2-6 5 0 2 1.8 3 3 3 1 0 1.7-.6 3-.6s2 .6 3 .6c1.2 0 3-1 3-3 0-2.8-3-5-6-5z" />
        </svg>
      </span>
      {withText && (
        <span className="font-display text-lg font-extrabold tracking-tight">
          PetCommerce
        </span>
      )}
    </div>
  );
}
