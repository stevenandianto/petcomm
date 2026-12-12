"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Bone, HeartPulse, PawPrint, Ribbon, Scissors, Soup, Sparkles, ToyBrick, type LucideIcon,
} from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { PetIcon } from "@/components/PetIcon";
import { ProductCard } from "@/components/ProductCard";
import { useAuth } from "@/components/AuthProvider";
import { api, assetUrl } from "@/lib/api";
import { enrichProduct } from "@/lib/product-helpers";
import type { Pet, PetType, Product, ProductCategory } from "@/lib/types";

const CATEGORIES: { name: string; key: ProductCategory; Icon: LucideIcon }[] = [
  { name: "Food", key: "food", Icon: Soup },
  { name: "Treats", key: "treats", Icon: Bone },
  { name: "Toys", key: "toys", Icon: ToyBrick },
  { name: "Health", key: "health", Icon: HeartPulse },
  { name: "Accessories", key: "accessories", Icon: Ribbon },
  { name: "Grooming", key: "grooming", Icon: Scissors },
];

/** Plural noun for a species, for headings like "What cats reach for first". */
const SPECIES_PLURAL: Record<PetType, string> = {
  cat: "cats",
  dog: "dogs",
  rabbit: "rabbits",
  bird: "birds",
  fish: "fish",
  other: "pets",
};

export default function HomePage() {
  const { user, status } = useAuth();

  const pets: Pet[] = useMemo(() => user?.pets ?? [], [user]);
  const [activePetId, setActivePetId] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  // Default to the first pet once the session arrives. FR-1.3: this is the value the
  // whole page personalises on — previously it was the literal string "cat".
  useEffect(() => {
    if (!activePetId && pets.length > 0) setActivePetId(pets[0].id);
  }, [pets, activePetId]);

  const activePet = pets.find((p) => p.id === activePetId) ?? pets[0] ?? null;

  useEffect(() => {
    if (status === "loading") return;
    let cancelled = false;
    setLoading(true);

    // With no pet on file there is nothing to personalise to, so show the whole
    // catalog rather than an empty grid.
    const params = activePet ? { petCategory: activePet.petType } : undefined;

    api
      .listProducts(params)
      .then(({ products }) => {
        if (!cancelled) {
          setProducts(products.map(enrichProduct));
          setLoadFailed(false);
        }
      })
      .catch(() => {
        // Was shown as "catalog is empty", which hid a backend outage.
        if (!cancelled) setLoadFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activePet, status]);

  const firstName = user?.name?.split(" ")[0];
  const shopHref = activePet ? `/products?pet=${activePet.petType}` : "/products";

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <section className="grid gap-4 lg:grid-cols-3">
          {/* personalised banner */}
          <div className="relative overflow-hidden rounded-lg bg-brand p-7 text-white lg:col-span-2">
            <div className="absolute right-6 top-1/2 h-48 w-48 -translate-y-1/2 rounded-full bg-white/10" />

            {activePet ? (
              <>
                <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wide">
                  <Sparkles size={14} aria-hidden /> Personalised for
                  <span className="rounded-full bg-white px-2 py-0.5 text-brand">
                    {activePet.name}
                  </span>
                </span>
                <h1 className="mt-4 max-w-sm font-display text-4xl font-extrabold capitalize leading-tight">
                  {activePet.petType === "other"
                    ? "Picked for your pet."
                    : `${activePet.petType} essentials, in one place.`}
                </h1>
                <p className="mt-3 max-w-sm text-sm text-white/80">
                  {activePet.breed ? `${activePet.breed} · ` : ""}
                  {activePet.ageYears ? `${activePet.ageYears} yr · ` : ""}
                  Vet-curated food, treats, and toys from Indonesian brands.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Link
                    href={shopHref}
                    className="rounded-sm bg-white px-5 py-3 text-sm font-semibold text-ink"
                  >
                    Shop the {activePet.petType} edit
                  </Link>
                  <Link
                    href="/pet-profile"
                    className="rounded-sm bg-white/15 px-5 py-3 text-sm font-semibold backdrop-blur"
                  >
                    Edit {activePet.name}&apos;s profile
                  </Link>
                </div>
                <PetIcon type={activePet.petType} size={72} className="absolute bottom-4 right-10 text-white/90" />
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wide">
                  <Sparkles size={14} aria-hidden /> One step left
                </span>
                <h1 className="mt-4 max-w-md font-display text-4xl font-extrabold leading-tight">
                  {firstName ? `${firstName}, tell us about your pet.` : "Tell us about your pet."}
                </h1>
                <p className="mt-3 max-w-sm text-sm text-white/80">
                  Add one profile and this page rebuilds itself around them — food,
                  treats, and toys for their species, not just any animal.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Link
                    href="/pet-profile"
                    className="rounded-sm bg-white px-5 py-3 text-sm font-semibold text-ink"
                  >
                    Add your pet
                  </Link>
                  <Link
                    href="/products"
                    className="rounded-sm bg-white/15 px-5 py-3 text-sm font-semibold backdrop-blur"
                  >
                    Browse everything
                  </Link>
                </div>
                <PawPrint size={72} aria-hidden className="absolute bottom-4 right-10 text-white/90" />
              </>
            )}
          </div>

          {/* pets side panel */}
          <div className="flex flex-col gap-4">
            <div className="rounded-lg bg-white p-6 shadow-card">
              <p className="font-mono text-xs font-bold uppercase tracking-wide text-brand">
                Your pets
              </p>
              {pets.length > 0 ? (
                <>
                  <ul className="mt-4 space-y-2">
                    {pets.map((pet) => (
                      <li key={pet.id}>
                        <button
                          onClick={() => setActivePetId(pet.id)}
                          aria-pressed={pet.id === activePet?.id}
                          className={`flex w-full items-center gap-3 rounded-md p-2 text-left transition ${
                            pet.id === activePet?.id
                              ? "bg-brand-soft"
                              : "hover:bg-cream"
                          }`}
                        >
                          <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-cream text-lg">
                            {pet.photoUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={assetUrl(pet.photoUrl)}
                                alt=""
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <PetIcon type={pet.petType} size={20} />
                            )}
                          </span>
                          <span className="text-sm">
                            <strong className="block">{pet.name}</strong>
                            <span className="text-ink-400">
                              {pet.breed || pet.petType}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  <Link
                    href="/pet-profile"
                    className="mt-4 inline-block text-sm font-semibold text-brand"
                  >
                    + Add another pet
                  </Link>
                </>
              ) : (
                <>
                  <p className="mt-3 text-sm text-ink-500">
                    No pet profiles yet. Adding one is what turns this page into
                    theirs.
                  </p>
                  <Link
                    href="/pet-profile"
                    className="mt-4 inline-block rounded-sm bg-ink px-4 py-2 text-sm font-semibold text-white"
                  >
                    Add a pet
                  </Link>
                </>
              )}
            </div>
          </div>
        </section>

        {/* category rail — each tile now actually filters */}
        <section className="mt-4 grid grid-cols-3 gap-4 md:grid-cols-6">
          {CATEGORIES.map((c) => (
            <Link
              key={c.key}
              href={
                activePet
                  ? `/products?pet=${activePet.petType}&category=${c.key}`
                  : `/products?category=${c.key}`
              }
              className="flex flex-col items-center gap-3 rounded-md bg-white p-5 shadow-card transition hover:shadow-lift"
            >
              <span className="grid h-12 w-12 place-items-center rounded-sm bg-brand-soft text-xl">
                <c.Icon size={24} aria-hidden />
              </span>
              <span className="text-sm font-semibold">{c.name}</span>
            </Link>
          ))}
        </section>

        {/* picked for pet */}
        <section className="mt-10">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="font-mono text-xs font-bold uppercase tracking-widest text-brand">
                {activePet ? `Picked for ${activePet.name}` : "From the catalog"}
              </p>
              <h2 className="mt-1 font-display text-3xl font-extrabold">
                {activePet
                  ? `What ${SPECIES_PLURAL[activePet.petType]} reach for first`
                  : "Everything in the aisle"}
              </h2>
            </div>
            <Link
              href={shopHref}
              className="hidden shrink-0 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white sm:block"
            >
              {/* Was a hardcoded "View all 124". */}
              View all{products.length ? ` ${products.length}` : ""} →
            </Link>
          </div>

          {loading ? (
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-64 animate-pulse rounded-md bg-cream" />
              ))}
            </div>
          ) : loadFailed ? (
            <p className="mt-5 rounded-sm bg-accent-coral/15 px-4 py-3 text-sm text-accent-coral">
              Couldn&apos;t load products. Check your connection and refresh.
            </p>
          ) : products.length > 0 ? (
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {products.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          ) : (
            <p className="py-16 text-center text-ink-400">
              {activePet
                ? `Nothing stocked for ${SPECIES_PLURAL[activePet.petType]} yet — check back soon.`
                : "The catalog is empty right now."}
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
