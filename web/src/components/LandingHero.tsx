"use client";

import Link from "next/link";
import { BookOpen, CalendarDays, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { PetIcon } from "@/components/PetIcon";
import { ProductVisual } from "@/components/ProductVisual";
import { api } from "@/lib/api";
import { PET_TYPE_LABEL, formatIDR, type PetType, type Product } from "@/lib/types";

const PETS: PetType[] = ["cat", "dog", "rabbit", "bird", "fish"];

/**
 * The hero's pet picker drives the panel beside it: picking a pet shows the top of
 * that pet's real shelf, and "Lanjut" opens the shop filtered to it. Before, the
 * picker buttons did nothing and the panel showed a made-up product.
 */
export function LandingHero() {
  const [pet, setPet] = useState<PetType>("cat");
  const [products, setProducts] = useState<Product[] | null>(null);

  useEffect(() => {
    let live = true;
    setProducts(null);
    api
      .listProducts({ petCategory: pet })
      .then(({ products }) => live && setProducts(products.slice(0, 3)))
      .catch(() => live && setProducts([]));
    return () => {
      live = false;
    };
  }, [pet]);

  const label = PET_TYPE_LABEL[pet];

  return (
    <section className="grid items-center gap-8 py-10 md:grid-cols-2 md:py-16">
      <div className="animate-fade-up">
        <span className="chip">
          <Sparkles size={14} aria-hidden /> Belanja, grooming, dan Pet Passport
        </span>
        <h1 className="mt-5 font-display text-5xl font-extrabold leading-[1.05] tracking-tight md:text-6xl">
          Semua kebutuhan anabul,
          <br />
          <span className="text-brand">beres di satu tempat.</span>
        </h1>
        <p className="mt-5 max-w-md text-ink-500">
          Belanja pakan dan pasir sesuai jenis hewanmu, booking grooming tanpa menunggu
          balasan chat, lalu ambil belanjaanmu sekalian waktu datang. Gratis ongkir.
        </p>

        <div className="mt-7 flex flex-wrap items-center gap-3 rounded-md border border-cream-200 bg-white p-3">
          <span className="px-2 text-xs font-bold uppercase tracking-wide text-ink-400">
            Hewanmu
          </span>
          <div className="flex gap-2" role="radiogroup" aria-label="Pilih hewanmu">
            {PETS.map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={pet === p}
                aria-label={PET_TYPE_LABEL[p]}
                title={PET_TYPE_LABEL[p]}
                onClick={() => setPet(p)}
                className={`grid h-10 w-10 place-items-center rounded-full transition ${
                  pet === p
                    ? "bg-brand-soft text-brand ring-2 ring-brand"
                    : "bg-cream text-ink-700 hover:bg-brand-50"
                }`}
              >
                <PetIcon type={p} size={20} />
              </button>
            ))}
          </div>
          <Link href={`/products?pet=${pet}`} className="btn-primary btn-sm ml-auto">
            Belanja {label.toLowerCase()} →
          </Link>
        </div>
      </div>

      {/* The real top of the chosen pet's shelf, plus the two other things the app does. */}
      <div className="animate-fade-up rounded-lg bg-brand-50 p-5 [animation-delay:80ms] md:p-6">
        <div className="rounded-md bg-white p-4 shadow-card">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-soft text-brand">
              <PetIcon type={pet} size={18} />
            </span>
            <p className="font-display font-bold">Rak {label.toLowerCase()}</p>
            <Link
              href={`/products?pet=${pet}`}
              className="ml-auto text-sm font-semibold text-brand hover:underline"
            >
              Lihat semua
            </Link>
          </div>

          <ul className="mt-3 divide-y divide-neutral-100">
            {products === null &&
              [0, 1, 2].map((i) => (
                <li key={i} className="flex items-center gap-3 py-3">
                  <span className="h-12 w-12 animate-pulse rounded-sm bg-neutral-100" />
                  <span className="h-4 flex-1 animate-pulse rounded bg-neutral-100" />
                </li>
              ))}
            {products?.length === 0 && (
              <li className="py-6 text-center text-sm text-ink-500">
                Produk untuk {label.toLowerCase()} segera hadir.
              </li>
            )}
            {products?.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/products/${p.id}`}
                  className="flex items-center gap-3 py-3 hover:opacity-80"
                >
                  <ProductVisual category={p.category} className="h-12 w-12 shrink-0 rounded-sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{p.name}</span>
                    <span className="block truncate text-xs text-ink-500">{p.brand}</span>
                  </span>
                  <span className="text-price-md font-bold">{formatIDR(p.price)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-4">
          <Link href="/services" className="rounded-md bg-white p-4 shadow-card hover:shadow-raised">
            <CalendarDays size={20} className="text-brand" aria-hidden />
            <p className="mt-2 text-sm font-bold">Booking tanpa chat</p>
            <p className="text-xs text-ink-500">Pilih jam yang kosong, langsung terkonfirmasi</p>
          </Link>
          <Link href="/signup" className="rounded-md bg-white p-4 shadow-card hover:shadow-raised">
            <BookOpen size={20} className="text-brand" aria-hidden />
            <p className="mt-2 text-sm font-bold">Pet Passport</p>
            <p className="text-xs text-ink-500">Vaksin tercatat, jadwal berikutnya selalu kelihatan</p>
          </Link>
        </div>
      </div>
    </section>
  );
}
