"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Bone, HeartPulse, PawPrint, Ribbon, Scissors, Soup, Sparkles, ToyBrick, type LucideIcon,
} from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { DueBadge } from "@/components/DueBadge";
import { PetIcon } from "@/components/PetIcon";
import { ProductCard } from "@/components/ProductCard";
import { useAuth } from "@/components/AuthProvider";
import { api, assetUrl } from "@/lib/api";
import { enrichProduct } from "@/lib/product-helpers";
import {
  CATEGORY_LABEL, HEALTH_RECORD_LABEL, PET_TYPE_LABEL,
  type Pet, type Product, type ProductCategory, type UpcomingDose,
} from "@/lib/types";

const CATEGORIES: { key: ProductCategory; Icon: LucideIcon }[] = [
  { key: "food", Icon: Soup },
  { key: "treats", Icon: Bone },
  { key: "toys", Icon: ToyBrick },
  { key: "health", Icon: HeartPulse },
  { key: "accessories", Icon: Ribbon },
  { key: "grooming", Icon: Scissors },
];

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

  // PRD Home: "Jadwal Vaksin Berikutnya". Soonest first, overdue ones on top.
  const [doses, setDoses] = useState<UpcomingDose[] | null>(null);
  useEffect(() => {
    if (pets.length === 0) return;
    let cancelled = false;
    api
      .upcomingDoses()
      .then(({ upcoming }) => !cancelled && setDoses(upcoming))
      .catch(() => !cancelled && setDoses(null));
    return () => {
      cancelled = true;
    };
  }, [pets]);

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
  const species = activePet ? (PET_TYPE_LABEL[activePet.petType] ?? activePet.petType).toLowerCase() : "";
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
                  <Sparkles size={14} aria-hidden /> Khusus untuk
                  <span className="rounded-full bg-white px-2 py-0.5 text-brand">
                    {activePet.name}
                  </span>
                </span>
                <h1 className="mt-4 max-w-sm font-display text-4xl font-extrabold leading-tight">
                  {activePet.petType === "other"
                    ? "Pilihan untuk hewanmu."
                    : `Semua kebutuhan ${species}, di satu tempat.`}
                </h1>
                <p className="mt-3 max-w-sm text-sm text-white/80">
                  {activePet.breed ? `${activePet.breed} · ` : ""}
                  {activePet.ageYears ? `${activePet.ageYears} th · ` : ""}
                  Makanan, camilan, dan mainan yang cocok buat dia.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Link
                    href={shopHref}
                    className="rounded-sm bg-white px-5 py-3 text-sm font-semibold text-ink"
                  >
                    Belanja untuk {species}
                  </Link>
                  <Link
                    href="/pet-profile"
                    className="rounded-sm bg-white/15 px-5 py-3 text-sm font-semibold backdrop-blur"
                  >
                    Ubah profil {activePet.name}
                  </Link>
                </div>
                <PetIcon type={activePet.petType} size={72} className="absolute bottom-4 right-10 text-white/90" />
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wide">
                  <Sparkles size={14} aria-hidden /> Tinggal satu langkah
                </span>
                <h1 className="mt-4 max-w-md font-display text-4xl font-extrabold leading-tight">
                  {firstName ? `${firstName}, ceritakan soal hewanmu.` : "Ceritakan soal hewanmu."}
                </h1>
                <p className="mt-3 max-w-sm text-sm text-white/80">
                  Tambah satu profil, dan halaman ini menyesuaikan diri: makanan,
                  camilan, dan mainan untuk jenis hewannya, bukan sembarang hewan.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Link
                    href="/pet-profile"
                    className="rounded-sm bg-white px-5 py-3 text-sm font-semibold text-ink"
                  >
                    Tambah hewanmu
                  </Link>
                  <Link
                    href="/products"
                    className="rounded-sm bg-white/15 px-5 py-3 text-sm font-semibold backdrop-blur"
                  >
                    Lihat semua produk
                  </Link>
                </div>
                <PawPrint size={72} aria-hidden className="absolute bottom-4 right-10 text-white/90" />
              </>
            )}
          </div>

          {/* pets side panel */}
          <div className="flex flex-col gap-4">
            <div className="card rounded-lg p-6">
              <p className="font-mono text-xs font-bold uppercase tracking-wide text-brand">
                Hewanmu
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
                              {pet.breed || PET_TYPE_LABEL[pet.petType]}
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
                    + Tambah hewan lain
                  </Link>
                </>
              ) : (
                <>
                  <p className="mt-3 text-sm text-ink-500">
                    Belum ada profil hewan. Tambah satu supaya halaman ini jadi
                    miliknya.
                  </p>
                  <Link
                    href="/pet-profile"
                    className="mt-4 inline-block rounded-sm bg-ink px-4 py-2 text-sm font-semibold text-white"
                  >
                    Tambah hewan
                  </Link>
                </>
              )}
            </div>
            {pets.length > 0 && doses && (
              <div className="card rounded-lg p-6">
                <p className="font-mono text-xs font-bold uppercase tracking-wide text-brand">
                  Jadwal berikutnya
                </p>
                {doses.length > 0 ? (
                  <ul className="mt-4 space-y-3">
                    {doses.slice(0, 3).map((d) => (
                      <li key={`${d.petId}-${d.kind}`}>
                        <Link href={`/passport/${d.petId}`} className="block rounded-md p-2 hover:bg-cream">
                          <span className="block text-sm">
                            <strong>{d.petName}</strong>
                            <span className="text-ink-400">
                              {" "}· {HEALTH_RECORD_LABEL[d.kind]} {d.name}
                            </span>
                          </span>
                          <span className="mt-2 inline-block">
                            <DueBadge nextDueOn={d.nextDueOn} />
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-ink-500">
                    Belum ada jadwal. Catat vaksin atau obat di Pet Passport supaya
                    pengingatnya muncul di sini.
                  </p>
                )}
                <Link href="/passport" className="mt-4 inline-block text-sm font-semibold text-brand">
                  Buka Pet Passport
                </Link>
              </div>
            )}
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
              className="flex flex-col items-center gap-3 card p-5 transition hover:shadow-lift"
            >
              <span className="grid h-12 w-12 place-items-center rounded-sm bg-brand-soft text-xl">
                <c.Icon size={24} aria-hidden />
              </span>
              <span className="text-sm font-semibold">{CATEGORY_LABEL[c.key]}</span>
            </Link>
          ))}
        </section>

        {/* picked for pet */}
        <section className="mt-10">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="font-mono text-xs font-bold uppercase tracking-widest text-brand">
                {activePet ? `Pilihan untuk ${activePet.name}` : "Dari katalog"}
              </p>
              <h2 className="mt-1 font-display text-3xl font-extrabold">
                {activePet
                  ? `Favorit para ${species}`
                  : "Semua produk di rak"}
              </h2>
            </div>
            <Link
              href={shopHref}
              className="hidden shrink-0 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white sm:block"
            >
              {/* Was a hardcoded "View all 124". */}
              Lihat semua{products.length ? ` ${products.length}` : ""} →
            </Link>
          </div>

          {loading ? (
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-64 animate-pulse rounded-md bg-cream" />
              ))}
            </div>
          ) : loadFailed ? (
            <p className="mt-5 alert-error">
              Produk gagal dimuat. Cek koneksimu lalu muat ulang halaman.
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
                ? `Belum ada produk untuk ${species}. Cek lagi nanti, ya.`
                : "Katalog masih kosong."}
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
