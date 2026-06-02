import { notFound } from "next/navigation";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { ProductVisual } from "@/components/ProductVisual";
import { PRODUCTS, getProduct } from "@/lib/mock-data";
import { formatIDR } from "@/lib/types";

// PRD frontend spec: /products/[id] uses SSR/ISR so social shares get a proper
// preview. generateStaticParams pre-renders the known catalog at build time.
export function generateStaticParams() {
  return PRODUCTS.map((p) => ({ id: p.id }));
}

export const revalidate = 300; // ISR: re-generate every 5 min

const SIZES = [
  { label: "0.75kg", price: 42900 },
  { label: "1.5kg", price: 78000, best: true },
  { label: "3kg", price: 144300 },
];

const RATING_BARS = [
  { star: 5, pct: 78 },
  { star: 4, pct: 14 },
  { star: 3, pct: 5 },
  { star: 2, pct: 2 },
  { star: 1, pct: 1 },
];

export default function ProductDetail({ params }: { params: { id: string } }) {
  const product = getProduct(params.id);
  if (!product) notFound();

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-6">
        {/* breadcrumb */}
        <nav className="flex items-center gap-2 text-sm text-ink-400">
          <Link href="/home">Shop</Link> ›{" "}
          <Link href="/products" className="capitalize">{product.petCategory}</Link> ›{" "}
          <span className="capitalize">{product.category}</span> ›{" "}
          <span className="text-ink">{product.name}</span>
        </nav>

        <div className="mt-5 grid gap-8 lg:grid-cols-2">
          {/* gallery */}
          <div>
            <ProductVisual gradient={product.gradient} className="aspect-square w-full" />
            <div className="mt-3 grid grid-cols-4 gap-3">
              {[0, 1, 2, 3].map((i) => (
                <ProductVisual
                  key={i}
                  gradient={product.gradient}
                  className={`aspect-square cursor-pointer ${
                    i === 0 ? "ring-2 ring-brand" : "opacity-70"
                  }`}
                />
              ))}
            </div>
          </div>

          {/* info */}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {product.badge && (
                <span className="rounded-full bg-accent-mint px-3 py-1 text-xs font-bold text-emerald-700">
                  ★ {product.badge}
                </span>
              )}
              <span className="rounded-full bg-cream px-3 py-1 text-xs font-bold uppercase text-ink-500">
                {product.petCategory} S
              </span>
            </div>
            <p className="mt-3 font-mono text-xs font-bold uppercase tracking-wider text-ink-400">
              {product.brand}
            </p>
            <h1 className="mt-1 font-display text-5xl font-extrabold leading-none">
              {product.name}
            </h1>

            <div className="mt-3 flex items-center gap-2 text-sm">
              <span className="text-accent-gold">★★★★★</span>
              <strong>{product.rating}</strong>
              <span className="text-ink-400">
                · {(product.soldCount / 1000).toFixed(1)}k sold · {product.reviewCount} reviews
              </span>
            </div>

            <div className="mt-4 flex items-end gap-3">
              <span className="font-display text-4xl font-extrabold">
                {formatIDR(product.price)}
              </span>
              <span className="pb-1 text-sm text-ink-400">
                per {product.weightGrams / 1000}kg
              </span>
              <span className="mb-1 rounded-full bg-accent-mint px-2 py-0.5 text-xs font-bold text-emerald-700">
                −12% bundle
              </span>
            </div>
            <p className="mt-1 text-sm text-ink-400">
              Or 3× {formatIDR(Math.round(product.price / 3))} with installments
            </p>

            <p className="mt-5 text-ink-700">{product.description}</p>

            {/* size selector */}
            <p className="mt-6 text-xs font-bold uppercase tracking-wide text-ink-500">Size</p>
            <div className="mt-2 grid grid-cols-3 gap-3">
              {SIZES.map((s) => (
                <button
                  key={s.label}
                  className={`relative rounded-xl border px-3 py-3 text-left transition ${
                    s.best
                      ? "border-brand bg-brand-soft"
                      : "border-cream-200 bg-white hover:border-ink-400"
                  }`}
                >
                  {s.best && (
                    <span className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-accent-coral px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                      Best value
                    </span>
                  )}
                  <span className="block font-bold">{s.label}</span>
                  <span className="block text-sm text-ink-500">{formatIDR(s.price)}</span>
                </button>
              ))}
            </div>

            {/* add to cart */}
            <div className="mt-5 flex items-center gap-3">
              <div className="flex items-center gap-3 rounded-xl bg-cream px-3 py-2.5">
                <button className="text-lg font-bold text-ink-500">−</button>
                <span className="w-6 text-center font-semibold">1</span>
                <button className="text-lg font-bold text-ink-500">+</button>
              </div>
              <Link href="/cart" className="btn-primary flex-1">
                Add to cart · {formatIDR(product.price)}
              </Link>
              <button className="grid h-12 w-12 place-items-center rounded-xl border border-cream-200 bg-white" aria-label="Save">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 21s-7-4.5-9.5-9C1 9 2.5 5 6 5c2 0 3.2 1.3 4 2.5C10.8 6.3 12 5 14 5c3.5 0 5 4 3.5 7-2.5 4.5-5.5 9-5.5 9z" />
                </svg>
              </button>
            </div>

            {/* ETA notice */}
            <div className="mt-4 rounded-xl bg-accent-gold/30 px-4 py-3 text-sm">
              🚚 <strong>Arrives Wed, May 27</strong> if you order in the next 4h 12m
              — to Jakarta Selatan 12410
            </div>
            <div className="mt-3 flex items-center gap-2 rounded-xl bg-brand-soft px-4 py-3 text-sm">
              <span className="text-brand">★</span>
              <span>
                <strong>Subscribe &amp; save 10%</strong> · auto-deliver every 6 weeks
                · cancel anytime
              </span>
              <Link href="#" className="ml-auto whitespace-nowrap font-semibold text-brand">
                Set up →
              </Link>
            </div>
          </div>
        </div>

        {/* specs + reviews */}
        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl bg-white p-6 shadow-card">
            <h2 className="font-display text-2xl font-extrabold">Specs</h2>
            <dl className="mt-4 divide-y divide-cream-200 text-sm">
              {[
                ["Weight", `${product.weightGrams / 1000} kg`],
                ["Brand", product.brand],
                ["Category", product.category],
                ["For", `${product.petCategory}s`],
                ["In stock", `${product.stock} units`],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between py-2.5">
                  <dt className="text-ink-500 capitalize">{k}</dt>
                  <dd className="font-semibold capitalize">{v}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="rounded-2xl bg-white p-6 shadow-card">
            <div className="flex items-start gap-6">
              <div className="text-center">
                <p className="font-display text-5xl font-extrabold">{product.rating}</p>
                <p className="text-accent-gold">★★★★★</p>
                <p className="mt-1 text-xs text-ink-400">{product.reviewCount} reviews</p>
              </div>
              <div className="flex-1 space-y-1.5">
                {RATING_BARS.map((r) => (
                  <div key={r.star} className="flex items-center gap-2 text-xs">
                    <span className="w-3 text-ink-400">{r.star}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-cream">
                      <div className="h-full rounded-full bg-accent-gold" style={{ width: `${r.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
