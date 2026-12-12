"use client";

import { ShoppingCart, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { ProductVisual } from "@/components/ProductVisual";
import { useCart } from "@/components/CartProvider";
import { api } from "@/lib/api";
import { enrichProduct } from "@/lib/product-helpers";
import { formatIDR, type Product } from "@/lib/types";

interface Line {
  product: Product;
  quantity: number;
}

export default function CartPage() {
  const { lines, ready, setQuantity, remove } = useCart();

  const [resolved, setResolved] = useState<Line[]>([]);
  const [loading, setLoading] = useState(true);
  /** Corrections we had to make to the stored cart, surfaced to the user. */
  const [notices, setNotices] = useState<string[]>([]);

  /**
   * Prices and stock always come from the API, never from what was stored. Stored
   * lines carry ids and quantities only, so what the page totals is what the server
   * will charge — and stock is whatever it is right now, not when the item was added.
   */
  const load = useCallback(async () => {
    if (lines.length === 0) {
      setResolved([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const messages: string[] = [];

    const results = await Promise.all(
      lines.map(async (line) => {
        try {
          const { product } = await api.getProduct(line.productId);
          return { line, product: enrichProduct(product) };
        } catch {
          return { line, product: null };
        }
      })
    );

    const next: Line[] = [];
    for (const { line, product } of results) {
      if (!product) {
        // Withdrawn from the catalog while it sat in the cart.
        messages.push("An item is no longer available and was removed.");
        remove(line.productId);
        continue;
      }
      if (product.stock <= 0) {
        messages.push(`${product.name} is out of stock and was removed.`);
        remove(line.productId);
        continue;
      }
      // FR-3.1: automatic validation when the quantity exceeds available stock.
      if (line.quantity > product.stock) {
        messages.push(
          `Only ${product.stock} of ${product.name} left — your quantity was reduced.`
        );
        setQuantity(line.productId, product.stock, product.stock);
        next.push({ product, quantity: product.stock });
        continue;
      }
      next.push({ product, quantity: line.quantity });
    }

    setResolved(next);
    // Merge rather than replace. Correcting the cart mutates `lines`, which re-runs
    // this pass — and the second pass finds nothing wrong, so replacing would wipe
    // the explanation before anyone saw it. That silent correction is exactly what
    // FR-3.1 asks us to surface.
    if (messages.length > 0) {
      setNotices((prev) => Array.from(new Set([...prev, ...messages])));
    }
    setLoading(false);
    // `lines` is intentionally the only trigger: re-running on every render would
    // loop, since this can call setQuantity/remove.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines]);

  useEffect(() => {
    if (!ready) return;
    void load();
  }, [ready, load]);

  const subtotal = resolved.reduce(
    (sum, l) => sum + l.product.price * l.quantity,
    0
  );
  const itemCount = resolved.reduce((sum, l) => sum + l.quantity, 0);

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="font-display text-4xl font-extrabold">
          Cart
          {itemCount > 0 && (
            <span className="text-ink-400">
              {" "}
              · {itemCount} {itemCount === 1 ? "item" : "items"}
            </span>
          )}
        </h1>

        {notices.length > 0 && (
          <div
            role="status"
            className="mt-5 flex items-start gap-3 rounded-sm bg-accent-gold/25 px-4 py-3 text-sm"
          >
            <ul className="flex-1 space-y-1">
              {notices.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => setNotices([])}
              className="shrink-0 font-semibold text-ink-500 hover:text-ink"
              aria-label="Dismiss notices"
            >
              <X size={20} aria-hidden />
            </button>
          </div>
        )}

        {(!ready || loading) && (
          <div className="mt-6 space-y-3">
            {[0, 1].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-md bg-cream" />
            ))}
          </div>
        )}

        {ready && !loading && resolved.length === 0 && (
          <div className="mt-8 rounded-lg bg-white p-10 text-center shadow-card">
            <ShoppingCart size={48} aria-hidden className="mx-auto text-brand" />
            <p className="mt-4 font-display text-2xl font-extrabold">
              Your cart is empty.
            </p>
            <p className="mt-2 text-ink-500">
              Everything you add shows up here, ready to check out.
            </p>
            <Link href="/products" className="btn-primary mt-6 inline-flex">
              Browse the catalog
            </Link>
          </div>
        )}

        {ready && !loading && resolved.length > 0 && (
          <>
            <ul className="mt-6 space-y-3">
              {resolved.map(({ product, quantity }) => (
                <li
                  key={product.id}
                  className="flex flex-wrap items-center gap-4 rounded-md bg-white p-4 shadow-card"
                >
                  <Link href={`/products/${product.id}`} className="shrink-0">
                    <ProductVisual
                      category={product.category}
                      className="h-20 w-20 rounded-sm"
                    />
                  </Link>

                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-xs font-bold uppercase tracking-wider text-ink-400">
                      {product.brand}
                    </p>
                    <Link
                      href={`/products/${product.id}`}
                      className="block font-semibold hover:underline"
                    >
                      {product.name}
                    </Link>
                    <p className="mt-0.5 text-sm text-ink-500">
                      {formatIDR(product.price)} each · {product.weightGrams / 1000}kg
                    </p>
                    {quantity >= product.stock && (
                      <p className="mt-0.5 text-xs font-semibold text-accent-coral">
                        Max available: {product.stock}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-3 rounded-sm bg-cream px-3 py-2">
                    <button
                      type="button"
                      onClick={() =>
                        setQuantity(product.id, quantity - 1, product.stock)
                      }
                      className="text-lg font-bold text-ink-500"
                      aria-label={`Decrease ${product.name}`}
                    >
                      −
                    </button>
                    <span className="w-6 text-center font-semibold">{quantity}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setQuantity(product.id, quantity + 1, product.stock)
                      }
                      disabled={quantity >= product.stock}
                      className="text-lg font-bold text-ink-500 disabled:opacity-30"
                      aria-label={`Increase ${product.name}`}
                    >
                      +
                    </button>
                  </div>

                  <div className="text-right">
                    <p className="font-display text-lg font-extrabold">
                      {formatIDR(product.price * quantity)}
                    </p>
                    <button
                      type="button"
                      onClick={() => remove(product.id)}
                      className="text-xs font-semibold text-ink-400 hover:text-accent-coral"
                    >
                      Remove
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-6 rounded-md bg-white p-6 shadow-card">
              <div className="flex items-center justify-between">
                <span className="text-ink-500">
                  Subtotal · {itemCount} {itemCount === 1 ? "item" : "items"}
                </span>
                <span className="font-display text-2xl font-extrabold">
                  {formatIDR(subtotal)}
                </span>
              </div>
              {/* Shipping is quoted at checkout from the destination and total weight;
                  it is deliberately not guessed at here. */}
              <p className="mt-1 text-sm text-ink-400">
                Shipping is calculated at checkout, from your address and the total
                weight.
              </p>

              <Link href="/checkout" className="btn-primary mt-5 w-full">
                Checkout · {formatIDR(subtotal)} →
              </Link>
              <Link
                href="/products"
                className="mt-3 block text-center text-sm font-semibold text-brand"
              >
                Keep shopping
              </Link>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
