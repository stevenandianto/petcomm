"use client";

import Link from "next/link";
import { Check, Star } from "lucide-react";
import { useState } from "react";
import { Product, formatIDR } from "@/lib/types";
import { isLowStock } from "@/lib/product-helpers";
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
    <div className="flex flex-col overflow-hidden rounded-md bg-white shadow-card transition hover:shadow-raised active:shadow-none">
      <Link href={`/products/${product.id}`} className="relative block">
        <ProductVisual category={product.category} className="aspect-square w-full rounded-none" />
        {product.badge && (
          <span className={`absolute left-2 top-2 rounded-xs px-1.5 py-0.5 text-micro text-white ${isLowStock(product) ? "bg-warning" : "bg-brand"}`}>
            {product.badge}
          </span>
        )}
        {soldOut && (
          <span className="absolute right-2 top-2 rounded-xs bg-error px-1.5 py-0.5 text-micro text-white">
            Sold out
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-3">
        <p className="text-caption text-ink-500">{product.brand}</p>
        <Link href={`/products/${product.id}`}>
          <h3 className="mt-0.5 line-clamp-2 text-body-md font-semibold text-ink hover:underline">
            {product.name}
          </h3>
        </Link>

        <div className="mt-2 flex items-center justify-between">
          <span className="text-price-md font-bold tabular-nums">{formatIDR(product.price)}</span>
          <span className="flex items-center gap-1 text-caption text-ink-500">
            <Star size={16} strokeWidth={2} className="fill-cream-300 text-cream-700" aria-hidden />
            {product.rating}
          </span>
        </div>

        <button
          type="button"
          onClick={handleAdd}
          disabled={!ready || soldOut || headroom <= 0}
          className="btn-ghost mt-3 w-full btn-sm disabled:cursor-not-allowed disabled:opacity-50"
        >
          {soldOut
            ? "Sold out"
            : headroom <= 0
              ? `All ${product.stock} in your cart`
              : justAdded
                ? <><Check size={20} aria-hidden /> Added</>
                : inCart > 0
                  ? `Add another (${inCart} in cart)`
                  : "Add to cart"}
        </button>
      </div>
    </div>
  );
}
