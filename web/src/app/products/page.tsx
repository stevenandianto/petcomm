"use client";

import { X } from "lucide-react";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { ProductCard } from "@/components/ProductCard";
import { api } from "@/lib/api";
import { enrichProduct } from "@/lib/product-helpers";
import { CATEGORY_LABEL, PET_TYPE_LABEL, Product, ProductCategory, PetType } from "@/lib/types";

const PETS: { key: PetType | "all"; label: string }[] = [
  { key: "all", label: "Semua hewan" },
  ...(["cat", "dog", "rabbit"] as const).map((key) => ({ key, label: PET_TYPE_LABEL[key] })),
];

const CATS: (ProductCategory | "all")[] = [
  "all",
  "food",
  "treats",
  "toys",
  "health",
  "accessories",
  "grooming",
];

const SORTS = {
  loved: { label: "Paling disukai", compare: (a: Product, b: Product) => b.rating - a.rating },
  cheap: { label: "Harga terendah", compare: (a: Product, b: Product) => a.price - b.price },
  pricey: { label: "Harga tertinggi", compare: (a: Product, b: Product) => b.price - a.price },
} as const;

type SortKey = keyof typeof SORTS;

function ProductsBrowser() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Filters live in the URL, not in component state. That makes a filtered listing
  // shareable and linkable — the header's "Cat"/"Dog" links and the search box both
  // just navigate. Previously these were local state and the pet defaulted to a
  // hardcoded "cat" regardless of how you arrived.
  const pet = (searchParams.get("pet") || "all") as PetType | "all";
  const cat = (searchParams.get("category") || "all") as ProductCategory | "all";
  const q = searchParams.get("q") || "";
  const sort = (searchParams.get("sort") || "loved") as SortKey;

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const setParam = useCallback(
    (key: string, value: string | null) => {
      const next = new URLSearchParams(searchParams.toString());
      if (!value || value === "all") next.delete(key);
      else next.set(key, value);
      const qs = next.toString();
      router.push(qs ? `/products?${qs}` : "/products");
    },
    [router, searchParams]
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    const params: Record<string, string> = {};
    if (pet !== "all") params.petCategory = pet;
    if (cat !== "all") params.category = cat;
    if (q) params.q = q;

    api
      .listProducts(params)
      .then((data) => {
        // A slow earlier request must not overwrite the results of a newer one.
        if (cancelled) return;
        setProducts(data.products.map(enrichProduct));
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Permintaan gagal");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [pet, cat, q]);

  // Sorting is client-side because the API has no sort parameter yet; the result set
  // is one unpaginated page, so this sorts everything the user can see.
  const sorted = useMemo(
    () => [...products].sort(SORTS[sort]?.compare ?? SORTS.loved.compare),
    [products, sort]
  );

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-6">
        {q && (
          <div className="mb-5 flex items-center gap-3">
            <p className="text-lg">
              Hasil untuk <strong>&ldquo;{q}&rdquo;</strong>
            </p>
            <button
              onClick={() => setParam("q", null)}
              className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-semibold shadow-card"
            >
              Hapus <X size={14} aria-hidden />
            </button>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {PETS.map((p) => (
            <button
              key={p.key}
              onClick={() => setParam("pet", p.key)}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                pet === p.key ? "bg-ink text-white" : "bg-white text-ink-700 shadow-card"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap gap-1 border-b border-cream-200">
          {CATS.map((c) => (
            <button
              key={c}
              onClick={() => setParam("category", c)}
              className={`relative px-3 py-2 text-sm font-medium transition ${
                cat === c ? "text-brand" : "text-ink-500 hover:text-ink"
              }`}
            >
              {c === "all" ? "Semua" : CATEGORY_LABEL[c]}
              {cat === c && (
                <span className="absolute inset-x-2 -bottom-px h-0.5 rounded bg-brand" />
              )}
            </button>
          ))}
        </div>

        <div className="mt-5 flex items-center justify-between gap-4">
          <p className="text-sm text-ink-500">
            {loading ? (
              "Memuat…"
            ) : (
              <>
                <strong className="text-ink">
                  {sorted.length} produk
                </strong>{" "}
                untuk {pet === "all" ? "semua hewan" : PET_TYPE_LABEL[pet]?.toLowerCase() ?? pet}
              </>
            )}
          </p>
          {/* Was a decorative button labelled "Most loved" that did nothing. */}
          <label className="flex items-center gap-2 text-sm">
            <span className="text-ink-400">Urutkan</span>
            <select
              value={sort}
              onChange={(e) => setParam("sort", e.target.value)}
              className="rounded-full bg-white px-3 py-1.5 text-sm font-medium shadow-card outline-none"
            >
              {Object.entries(SORTS).map(([key, { label }]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {error && (
          <div className="mt-5 rounded-sm bg-accent-coral/15 px-4 py-3 text-sm text-accent-coral">
            Produk gagal dimuat. Coba lagi, ya.
          </div>
        )}

        {loading && (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-64 animate-pulse rounded-md bg-cream" />
            ))}
          </div>
        )}

        {!loading && !error && sorted.length > 0 && (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {sorted.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}

        {!loading && !error && sorted.length === 0 && (
          <p className="py-20 text-center text-ink-400">
            {q
              ? `Tidak ada yang cocok dengan “${q}”. Coba kata lain.`
              : "Belum ada produk yang cocok dengan filter ini."}
          </p>
        )}
      </main>
    </div>
  );
}

export default function ProductsPage() {
  // useSearchParams needs a Suspense boundary so this page can still be prerendered.
  return (
    <Suspense
      fallback={
        <div className="min-h-screen">
          <SiteHeader />
        </div>
      }
    >
      <ProductsBrowser />
    </Suspense>
  );
}
