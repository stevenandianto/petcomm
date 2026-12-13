"use client";

import Link from "next/link";
import { useState } from "react";
import { useCart } from "./CartProvider";
import { formatIDR, type Product } from "@/lib/types";

/**
 * The interactive part of the product page. Kept as a small client island so the
 * page itself stays a server component with ISR — PRD §5A wants the catalog
 * server-rendered so shared links carry a real preview.
 */
export function AddToCart({ product }: { product: Product }) {
  const { add, lines, ready } = useCart();
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);

  const inCart = lines.find((l) => l.productId === product.id)?.quantity ?? 0;
  const outOfStock = product.stock <= 0;
  // FR-3.1: quantity may never exceed stock. The remaining headroom accounts for
  // what is already in the cart, so two adds cannot together exceed it.
  const headroom = Math.max(0, product.stock - inCart);
  const canAdd = !outOfStock && headroom > 0;

  function handleAdd() {
    if (!canAdd) return;
    add(product.id, Math.min(quantity, headroom), product.stock);
    setAdded(true);
    setQuantity(1);
  }

  if (outOfStock) {
    return (
      <div className="mt-5 rounded-sm bg-cream px-4 py-4 text-sm font-semibold text-ink-500">
        Stok habis. Kami akan segera menyetok ulang.
      </div>
    );
  }

  return (
    <div className="mt-5">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-3 rounded-sm bg-cream px-3 py-2.5">
          <button
            type="button"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            disabled={quantity <= 1}
            className="text-lg font-bold text-ink-500 disabled:opacity-30"
            aria-label="Kurangi jumlah"
          >
            −
          </button>
          <span className="w-6 text-center font-semibold" aria-live="polite">
            {quantity}
          </span>
          <button
            type="button"
            onClick={() => setQuantity((q) => Math.min(headroom, q + 1))}
            disabled={quantity >= headroom}
            className="text-lg font-bold text-ink-500 disabled:opacity-30"
            aria-label="Tambah jumlah"
          >
            +
          </button>
        </div>

        <button
          type="button"
          onClick={handleAdd}
          disabled={!canAdd || !ready}
          className="btn-primary flex-1 disabled:opacity-60"
        >
          Tambah ke keranjang · {formatIDR(product.price * quantity)}
        </button>
      </div>

      <p className="mt-2 text-sm text-ink-400">
        {headroom === 0
          ? `Semua ${product.stock} stok sudah ada di keranjangmu.`
          : `Stok ${product.stock}`}
        {inCart > 0 && ` · ${inCart} di keranjangmu`}
      </p>

      {added && (
        <div
          role="status"
          className="mt-3 flex items-center gap-3 rounded-sm bg-accent-mint px-4 py-3 text-sm font-semibold text-mint-700"
        >
          Sudah masuk keranjang.
          <Link href="/cart" className="ml-auto whitespace-nowrap underline">
            Lihat keranjang →
          </Link>
        </div>
      )}
    </div>
  );
}
