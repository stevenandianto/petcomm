import { clsx } from "clsx";
import { memo } from "react";
import type { ProductCategory } from "@/lib/types";

/**
 * Illustrated packaging, per the design system: product brands are fictional, so
 * every product image is a flat pack drawing on a pastel square. Colour follows
 * the category (food in cream, health in mint, toys and accessories in purple) and
 * the pack shape varies so a grid does not look repeated.
 */
type Tone = { tile: string; fill: string; accent: string };

const CREAM: Tone = { tile: "bg-cream-50", fill: "fill-cream-300", accent: "fill-cream-50" };
const MINT: Tone = { tile: "bg-mint-50", fill: "fill-mint-300", accent: "fill-mint-50" };
const PURPLE: Tone = { tile: "bg-brand-50", fill: "fill-brand-300", accent: "fill-brand-50" };

const TONE: Record<ProductCategory, Tone> = {
  food: CREAM,
  treats: CREAM,
  health: MINT,
  grooming: MINT,
  toys: PURPLE,
  accessories: PURPLE,
};

function Pack({ category, tone }: { category: ProductCategory; tone: Tone }) {
  switch (category) {
    case "food": // bag
      return (
        <>
          <path d="M30 26h40l6 66H24z" className={tone.fill} />
          <path d="M30 26l4-10h32l4 10" className={tone.accent} />
          <rect x="36" y="48" width="28" height="20" rx="4" className={tone.accent} />
        </>
      );
    case "treats": // box, also for any category added later
    default:
      return (
        <>
          <rect x="24" y="34" width="52" height="56" rx="8" className={tone.fill} />
          <path d="M24 50h52" />
          <circle cx="50" cy="70" r="9" className={tone.accent} />
        </>
      );
    case "health": // bottle
    case "grooming":
      return (
        <>
          <rect x="40" y="14" width="20" height="14" rx="4" className={tone.accent} />
          <rect x="30" y="28" width="40" height="62" rx="10" className={tone.fill} />
          <rect x="38" y="48" width="24" height="22" rx="4" className={tone.accent} />
        </>
      );
    case "toys": // ball
      return (
        <>
          <circle cx="50" cy="56" r="30" className={tone.fill} />
          <path d="M22 50c14 8 42 8 56 0M26 70c12-6 36-6 48 0" fill="none" />
        </>
      );
    case "accessories": // can
      return (
        <>
          <rect x="28" y="30" width="44" height="58" rx="8" className={tone.fill} />
          <ellipse cx="50" cy="30" rx="22" ry="7" className={tone.accent} />
          <rect x="34" y="50" width="32" height="18" rx="4" className={tone.accent} />
        </>
      );
  }
}

export const ProductVisual = memo(function ProductVisual({
  category,
  className,
}: {
  category: ProductCategory;
  className?: string;
}) {
  const tone = TONE[category] ?? PURPLE;
  return (
    <div className={clsx("grid place-items-center overflow-hidden rounded-md p-3", tone.tile, className)}>
      {/* Outline: ink, 2px like Lucide; children inherit it. */}
      <svg
        viewBox="0 0 100 100"
        className="h-3/4 w-3/4 stroke-ink"
        strokeWidth={2}
        strokeLinejoin="round"
        aria-hidden
      >
        <Pack category={category} tone={tone} />
      </svg>
    </div>
  );
});
