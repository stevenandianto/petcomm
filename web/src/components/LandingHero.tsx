"use client";

import Link from "next/link";
import { BookOpen, CalendarDays, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { LivePet } from "@/components/LivePet";
import { PET_NAME, PET_WALL, PetCharacter, type CharacterPet } from "@/components/PetCharacter";
import { ProductVisual } from "@/components/ProductVisual";
import { api } from "@/lib/api";
import { PET_TYPE_LABEL, formatIDR, type PetType, type Product } from "@/lib/types";

const PETS: CharacterPet[] = ["cat", "dog", "rabbit", "bird", "fish"];

/**
 * The hero's pet picker drives the panel beside it: picking a pet shows the top of
 * that pet's real shelf, and "Lanjut" opens the shop filtered to it. Before, the
 * picker buttons did nothing and the panel showed a made-up product.
 */
export function LandingHero() {
  const [pet, setPet] = useState<CharacterPet>("cat");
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

  const label = PET_TYPE_LABEL[pet as PetType];
  const name = PET_NAME[pet];

  return (
    <section className="grid grid-cols-1 items-center gap-8 py-10 md:grid-cols-2 md:py-16">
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

        <div className="mt-7 rounded-md border border-cream-200 bg-white p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-ink-400">
            Siapa yang belanja hari ini?
          </p>
          <div className="mt-3 flex flex-wrap gap-2.5" role="radiogroup" aria-label="Pilih hewanmu">
            {PETS.map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={pet === p}
                aria-label={PET_TYPE_LABEL[p as PetType]}
                title={PET_TYPE_LABEL[p as PetType]}
                onClick={() => setPet(p)}
                style={{ backgroundColor: PET_WALL[p] }}
                className={`grid h-12 w-12 place-items-end overflow-hidden rounded-full transition active:scale-95 ${
                  pet === p ? "ring-2 ring-brand ring-offset-2" : "opacity-80 hover:opacity-100"
                }`}
              >
                <PetCharacter type={p} crop className="h-[82%] w-full" />
              </button>
            ))}
          </div>
          <Link href={`/products?pet=${pet}`} className="btn-primary mt-4 w-full sm:w-auto">
            Belanja buat {name} →
          </Link>
        </div>
      </div>

      {/* The real top of the chosen pet's shelf, plus the two other things the app does. */}
      <div className="animate-fade-up rounded-lg bg-brand-50 p-5 [animation-delay:80ms] md:p-6">
        {/* The shopper: looks back at you, and enjoys being petted. */}
        <div
          className="relative h-52 overflow-hidden rounded-md transition-colors duration-500"
          style={{ backgroundColor: PET_WALL[pet] }}
        >
          <p key={`sign-${pet}`} className="pet-enter absolute inset-x-0 top-4 text-center font-display text-2xl font-extrabold text-white">
            Rak {name}
          </p>
          <p className="absolute right-3 top-14 rounded-full bg-white/20 px-2.5 py-1 text-xs font-semibold text-white">
            Elus aku
          </p>
          <LivePet key={`pet-${pet}`} type={pet} className="absolute bottom-0 left-1/2 h-36 w-40 -translate-x-1/2" />
        </div>

        <div className="mt-4 rounded-md bg-white p-4 shadow-card">
          <div className="flex items-center gap-2">
            <p className="font-display font-bold">
              Pilihan buat {name} si {label.toLowerCase()}
            </p>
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
