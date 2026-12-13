import { Star } from "lucide-react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { ProductVisual } from "@/components/ProductVisual";
import { AddToCart } from "@/components/AddToCart";
import { api, ApiError } from "@/lib/api";
import { enrichProduct, isLowStock } from "@/lib/product-helpers";
import { CATEGORY_LABEL, PET_TYPE_LABEL, formatIDR, type Product } from "@/lib/types";

export const revalidate = 300;

/**
 * Removed from this page, and why — all of it was fixed markup that looked like data:
 *
 * - A size grid (0.75/1.5/3 kg with their own prices), identical for every product.
 *   Product variants are deferred (decision D3): the schema carries one price, stock
 *   and weight per product, so a size choice could not affect what went in the cart.
 * - A 78/14/5/2/1 star histogram, the same for every product. The API returns an
 *   average and a count, never a per-star breakdown, so this could not be real.
 * - A literal ★★★★★ that ignored product.rating — now rendered from the rating.
 * - "−12% bundle" and "3× instalments": no such pricing exists.
 * - "Arrives Wed, May 27 … in the next 4h 12m … Jakarta Selatan 12410": a hardcoded
 *   date, countdown and postcode. A real ETA needs the courier API and a destination.
 * - "Subscribe & save 10%": there are no subscriptions.
 * - Three extra gallery thumbnails showing the same placeholder; products have one
 *   image field's worth of data, and today not even that.
 */

/** Renders the actual rating rather than five filled stars regardless of it. */
function Stars({ rating }: { rating: number }) {
  const rounded = Math.round(rating);
  return (
    <span className="inline-flex" role="img" aria-label={`${rating} dari 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          size={16}
          aria-hidden
          className={n <= rounded ? "fill-cream-300 text-cream-700" : "text-neutral-200"}
        />
      ))}
    </span>
  );
}

export default async function ProductDetail({ params }: { params: { id: string } }) {
  let product: Product;
  try {
    const data = await api.getProduct(params.id);
    product = enrichProduct(data.product);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    throw err; // network or server failure: Next's error page, not a false "not found"
  }

  const species = PET_TYPE_LABEL[product.petCategory] ?? product.petCategory;
  const category = CATEGORY_LABEL[product.category] ?? product.category;

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <nav className="flex flex-wrap items-center gap-2 text-sm text-ink-400">
          <Link href="/home">Belanja</Link> ›{" "}
          <Link href={`/products?pet=${product.petCategory}`}>
            {species}
          </Link>{" "}
          ›{" "}
          <Link
            href={`/products?pet=${product.petCategory}&category=${product.category}`}
          >
            {category}
          </Link>{" "}
          › <span className="text-ink">{product.name}</span>
        </nav>

        <div className="mt-5 grid gap-8 lg:grid-cols-2">
          <ProductVisual category={product.category} className="aspect-square w-full" />

          <div>
            <div className="flex flex-wrap items-center gap-2">
              {product.badge && (
                <span className={`rounded-xs px-2 py-0.5 text-micro font-bold text-white ${isLowStock(product) ? "bg-warning" : "bg-brand"}`}>
                  {product.badge}
                </span>
              )}
              <span className="rounded-full bg-cream px-3 py-1 text-xs font-bold uppercase text-ink-500">
                Untuk {species}
              </span>
            </div>
            <p className="mt-3 font-mono text-xs font-bold uppercase tracking-wider text-ink-400">
              {product.brand}
            </p>
            <h1 className="mt-1 font-display text-5xl font-extrabold leading-none">
              {product.name}
            </h1>

            <div className="mt-3 flex items-center gap-2 text-sm">
              <Stars rating={product.rating} />
              <strong>{product.rating}</strong>
              <span className="text-ink-400">· {product.reviewCount} ulasan</span>
            </div>

            <div className="mt-4 flex items-end gap-3">
              <span className="font-display text-4xl font-extrabold">
                {formatIDR(product.price)}
              </span>
              <span className="pb-1 text-sm text-ink-400">
                per {product.weightGrams / 1000} kg
              </span>
            </div>

            <p className="mt-5 text-ink-700">{product.description}</p>

            <AddToCart product={product} />
          </div>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          <div className="rounded-md bg-white p-6 shadow-card">
            <h2 className="font-display text-2xl font-extrabold">Spesifikasi</h2>
            <dl className="mt-4 divide-y divide-cream-200 text-sm">
              {[
                ["Berat", `${product.weightGrams / 1000} kg`],
                ["Merek", product.brand],
                ["Kategori", category],
                ["Untuk", species],
                ["Stok", `${product.stock} unit`],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between py-2.5">
                  <dt className="text-ink-500">{k}</dt>
                  <dd className="font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="rounded-md bg-white p-6 shadow-card">
            <h2 className="font-display text-2xl font-extrabold">Rating</h2>
            <div className="mt-4 flex items-center gap-6">
              <div className="text-center">
                <p className="font-display text-5xl font-extrabold">{product.rating}</p>
                <Stars rating={product.rating} />
                <p className="mt-1 text-xs text-ink-400">
                  {product.reviewCount} ulasan
                </p>
              </div>
              <p className="flex-1 text-sm text-ink-500">
                Rata-rata dari {product.reviewCount} pembelian terverifikasi. Ulasan
                satu per satu belum ditampilkan.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
