"use client";

import { useState, useEffect } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { ProductCard } from "@/components/ProductCard";
import { api } from "@/lib/api";
import { enrichProduct } from "@/lib/product-helpers";
import { Product, ProductCategory, PetType } from "@/lib/types";

const PETS: { key: PetType | "all"; label: string }[] = [
  { key: "all", label: "All pets" },
  { key: "cat", label: "🐱 Cat" },
  { key: "dog", label: "🐶 Dog" },
  { key: "rabbit", label: "🐰 Rabbit" },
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

export default function ProductsPage() {
  const [pet, setPet] = useState<PetType | "all">("cat");
  const [cat, setCat] = useState<ProductCategory | "all">("all");
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    const params: Record<string, string> = {};
    if (pet !== "all") params.petCategory = pet;
    if (cat !== "all") params.category = cat;

    api.listProducts(params)
      .then((data) => setProducts(data.products.map(enrichProduct)))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [pet, cat]);

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-6">
        {/* pet filter pills */}
        <div className="flex flex-wrap gap-2">
          {PETS.map((p) => (
            <button
              key={p.key}
              onClick={() => setPet(p.key)}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                pet === p.key ? "bg-ink text-white" : "bg-white text-ink-700 shadow-card"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* category tabs */}
        <div className="mt-4 flex flex-wrap gap-1 border-b border-cream-200">
          {CATS.map((c) => (
            <button
              key={c}
              onClick={() => setCat(c)}
              className={`relative px-3 py-2 text-sm font-medium capitalize transition ${
                cat === c ? "text-brand" : "text-ink-500 hover:text-ink"
              }`}
            >
              {c === "all" ? "All" : c}
              {cat === c && (
                <span className="absolute inset-x-2 -bottom-px h-0.5 rounded bg-brand" />
              )}
            </button>
          ))}
        </div>

        <div className="mt-5 flex items-center justify-between">
          <p className="text-sm text-ink-500">
            <strong className="text-ink">{products.length} items</strong> for{" "}
            {pet === "all" ? "all pets" : `${pet}s`}
          </p>
          <button className="flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-sm font-medium shadow-card">
            Most loved
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
        </div>

        {error && (
          <div className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
            Could not load products. Please try again.
          </div>
        )}

        {loading && (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-64 animate-pulse rounded-2xl bg-cream" />
            ))}
          </div>
        )}

        {!loading && !error && (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {products.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}

        {!loading && !error && products.length === 0 && (
          <p className="py-20 text-center text-ink-400">
            No products match those filters yet.
          </p>
        )}
      </main>
    </div>
  );
}
