import { clsx } from "clsx";

// The slides use a gradient tile with a simple white "bowl" line illustration as
// the product image placeholder. This reproduces that motif.
export function ProductVisual({
  gradient = "from-gray-200 to-gray-400",
  className,
  label,
}: {
  gradient?: string;
  className?: string;
  label?: string;
}) {
  return (
    <div
      className={clsx(
        "relative grid place-items-center overflow-hidden rounded-xl bg-gradient-to-br",
        gradient,
        className
      )}
    >
      {/* diagonal sheen */}
      <div className="pointer-events-none absolute inset-0 opacity-30 [background:repeating-linear-gradient(135deg,rgba(255,255,255,.25)_0_2px,transparent_2px_14px)]" />
      <svg viewBox="0 0 120 70" className="w-1/2" fill="none" aria-hidden>
        <path
          d="M10 22c0 27 22 40 50 40s50-13 50-40"
          stroke="white"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </svg>
      {label && (
        <span className="absolute bottom-2 left-3 font-mono text-[10px] font-semibold uppercase tracking-wider text-white/70">
          {label}
        </span>
      )}
    </div>
  );
}
