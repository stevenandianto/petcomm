"use client";

import { useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { ProductCard } from "@/components/ProductCard";
import { PRODUCTS } from "@/lib/mock-data";
import { ProductCategory, PetType } from "@/lib/types";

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

  const filtered = PRODUCTS.filter(
    (p) =>
      (pet === "all" || p.petCategory === pet) &&
      (cat === "all" || p.category === cat)
  );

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
            <strong className="text-ink">{filtered.length} items</strong> for{" "}
            {pet === "all" ? "all pets" : `${pet}s`}
          </p>
          <button className="flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-sm font-medium shadow-card">
            Most loved
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {filtered.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>

        {filtered.length === 0 && (
          <p className="py-20 text-center text-ink-400">
            No products match those filters yet.
          </p>
        )}
      </main>
    </div>
  );
}
