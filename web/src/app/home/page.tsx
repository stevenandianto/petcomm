import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { ProductCard } from "@/components/ProductCard";
import { api } from "@/lib/api";
import { enrichProduct } from "@/lib/product-helpers";
import { Product } from "@/lib/types";

const CATEGORIES = [
  { name: "Food", icon: "🥣" },
  { name: "Treats", icon: "🦴" },
  { name: "Toys", icon: "🧶" },
  { name: "Health", icon: "➕" },
  { name: "Accessories", icon: "🎀" },
  { name: "Grooming", icon: "🪮" },
];

export const revalidate = 60;

export default async function HomePage() {
  let catProducts: Product[] = [];
  try {
    const data = await api.listProducts({ petCategory: "cat" });
    catProducts = data.products.map(enrichProduct);
  } catch {
    catProducts = [];
  }

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-6">
        {/* hero grid */}
        <section className="grid gap-4 lg:grid-cols-3">
          {/* main personalised banner */}
          <div className="relative overflow-hidden rounded-3xl bg-brand p-7 text-white lg:col-span-2">
            <div className="absolute right-6 top-1/2 h-48 w-48 -translate-y-1/2 rounded-full bg-white/10" />
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wide">
              ★ Personalised for <span className="rounded-full bg-white px-2 py-0.5 text-brand">Mochi</span>
            </span>
            <h1 className="mt-4 max-w-xs font-display text-4xl font-extrabold leading-tight">
              Cat essentials, restocked weekly.
            </h1>
            <p className="mt-3 max-w-sm text-sm text-white/80">
              Vet-curated food, treats, and toys. Indonesian brands, fast courier —
              JNE, SiCepat, GoSend instant.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/products" className="rounded-xl bg-white px-5 py-3 text-sm font-semibold text-ink">
                Shop the cat edit
              </Link>
              <Link href="/products" className="rounded-xl bg-white/15 px-5 py-3 text-sm font-semibold backdrop-blur">
                Build a meal plan
              </Link>
            </div>
            <span className="absolute bottom-4 right-10 text-7xl">🐈</span>
          </div>

          {/* side promos */}
          <div className="flex flex-col gap-4">
            <div className="relative overflow-hidden rounded-3xl bg-accent-peach p-6">
              <p className="font-mono text-xs font-bold uppercase tracking-wide text-accent-coral">
                Subscribe &amp; save
              </p>
              <p className="mt-2 font-display text-2xl font-extrabold leading-tight">
                10% off your <em className="text-accent-coral">monthly kibble</em>.
              </p>
              <p className="mt-3 text-sm text-ink-500">Cancel anytime · No commitment</p>
              <Link href="#" className="mt-4 inline-block rounded-xl bg-ink px-4 py-2 text-sm font-semibold text-white">
                Learn more
              </Link>
            </div>
            <div className="relative overflow-hidden rounded-3xl bg-accent-gold p-6">
              <span className="inline-block rounded-full bg-white/40 px-2 py-0.5 text-xs font-bold uppercase tracking-wide">
                Vet-on-call
              </span>
              <p className="mt-3 font-display text-xl font-extrabold leading-tight text-white">
                Free chat with a vet, weekdays 9-6.
              </p>
              <Link href="#" className="mt-4 inline-block text-sm font-semibold">
                Book a slot →
              </Link>
              <span className="absolute bottom-3 right-4 text-4xl">🩺</span>
            </div>
          </div>
        </section>

        {/* category rail */}
        <section className="mt-4 grid grid-cols-3 gap-4 md:grid-cols-6">
          {CATEGORIES.map((c) => (
            <Link
              key={c.name}
              href="/products"
              className="flex flex-col items-center gap-3 rounded-2xl bg-white p-5 shadow-card transition hover:shadow-lift"
            >
              <span className="grid h-12 w-12 place-items-center rounded-xl bg-brand-soft text-xl">
                {c.icon}
              </span>
              <span className="text-sm font-semibold">{c.name}</span>
            </Link>
          ))}
        </section>

        {/* picked for pet */}
        <section className="mt-10">
          <div className="flex items-end justify-between">
            <div>
              <p className="font-mono text-xs font-bold uppercase tracking-widest text-brand">
                ★ Picked for Mochi
              </p>
              <h2 className="mt-1 font-display text-3xl font-extrabold">
                What cats reach for first
              </h2>
            </div>
            <div className="hidden gap-2 sm:flex">
              <span className="rounded-full bg-cream px-3 py-1.5 text-sm">All food</span>
              <span className="rounded-full bg-cream px-3 py-1.5 text-sm">All toys</span>
              <Link href="/products" className="rounded-full bg-ink px-3 py-1.5 text-sm font-semibold text-white">
                View all 124 →
              </Link>
            </div>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {catProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
