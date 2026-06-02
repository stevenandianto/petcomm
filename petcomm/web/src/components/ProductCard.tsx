import Link from "next/link";
import { Product, formatIDR } from "@/lib/types";
import { ProductVisual } from "./ProductVisual";

export function ProductCard({ product }: { product: Product }) {
  return (
    <Link
      href={`/products/${product.id}`}
      className="group block overflow-hidden rounded-2xl bg-white shadow-card transition hover:shadow-lift"
    >
      <div className="relative">
        <ProductVisual
          gradient={product.gradient}
          className="aspect-[4/3] w-full rounded-none"
          label={`${product.category}/${product.id}`}
        />
        <button
          className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/90 text-ink shadow-sm transition hover:bg-white"
          aria-label="Save to wishlist"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 21s-7-4.5-9.5-9C1 9 2.5 5 6 5c2 0 3.2 1.3 4 2.5C10.8 6.3 12 5 14 5c3.5 0 5 4 3.5 7-2.5 4.5-5.5 9-5.5 9z" />
          </svg>
        </button>
        {product.badge && (
          <span className="absolute left-3 top-3 rounded-full bg-brand px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white">
            {product.badge}
          </span>
        )}
      </div>
      <div className="p-4">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-400">
          {product.brand}
        </p>
        <h3 className="mt-0.5 font-display font-bold leading-tight text-ink">
          {product.name}
        </h3>
        <div className="mt-3 flex items-center justify-between">
          <span className="font-display text-lg font-extrabold">
            {formatIDR(product.price)}
          </span>
          <span className="flex items-center gap-1 text-sm text-ink-500">
            <span className="text-accent-gold">★</span>
            {product.rating}
          </span>
        </div>
      </div>
    </Link>
  );
}
