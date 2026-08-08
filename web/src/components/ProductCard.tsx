"use client";

import Link from "next/link";
import { useState } from "react";
import { Product, formatIDR } from "@/lib/types";
import { ProductVisual } from "./ProductVisual";
import { useCart } from "./CartProvider";

/**
 * The wishlist heart that used to sit here is gone. It had no handler and no
 * endpoint, and because it was nested inside the card's <Link>, clicking it
 * navigated to the product instead of doing nothing visibly — the worst of both.
 * Inline add-to-cart (design slide 33) takes its place, and the card is no longer
 * one big anchor so the button is legal markup.
 */
export function ProductCard({ product }: { product: Product }) {
  const { add, lines, ready } = useCart();
  const [justAdded, setJustAdded] = useState(false);

  const inCart = lines.find((l) => l.productId === product.id)?.quantity ?? 0;
  const headroom = Math.max(0, product.stock - inCart);
  const soldOut = product.stock <= 0;

  function handleAdd() {
    if (headroom <= 0) return;
    add(product.id, 1, product.stock);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1600);
  }

  return (
    <div className="group flex flex-col overflow-hidden rounded-2xl bg-white shadow-card transition hover:shadow-lift">
      <Link href={`/products/${product.id}`} className="relative block">
        <ProductVisual
          gradient={product.gradient}
          className="aspect-[4/3] w-full rounded-none"
          label={`${product.category}/${product.id}`}
        />
        {product.badge && (
          <span className="absolute left-3 top-3 rounded-full bg-brand px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white">
            {product.badge}
          </span>
        )}
        {soldOut && (
          <span className="absolute right-3 top-3 rounded-full bg-ink px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white">
            Sold out
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-4">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-400">
          {product.brand}
        </p>
        <Link href={`/products/${product.id}`}>
          <h3 className="mt-0.5 font-display font-bold leading-tight text-ink hover:underline">
            {product.name}
          </h3>
        </Link>

        <div className="mt-3 flex items-center justify-between">
          <span className="font-display text-lg font-extrabold">
            {formatIDR(product.price)}
          </span>
          <span className="flex items-center gap-1 text-sm text-ink-500">
            <span className="text-accent-gold">★</span>
            {product.rating}
          </span>
        </div>

        <button
          type="button"
          onClick={handleAdd}
          disabled={!ready || soldOut || headroom <= 0}
          className="btn-ghost mt-3 w-full py-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-50"
        >
          {soldOut
            ? "Sold out"
            : headroom <= 0
              ? `All ${product.stock} in your cart`
              : justAdded
                ? "Added ✓"
                : inCart > 0
                  ? `Add another (${inCart} in cart)`
                  : "Add to cart"}
        </button>
      </div>
    </div>
  );
}
