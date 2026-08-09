"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { api, ApiError, type ProductInput } from "@/lib/api";
import {
  formatIDR,
  type PetType,
  type Product,
  type ProductCategory,
} from "@/lib/types";

/** Product management (PRD §4): add, edit, update stock, delete. */
const CATEGORIES: ProductCategory[] = [
  "food",
  "treats",
  "toys",
  "health",
  "accessories",
  "grooming",
];

const PET_TYPES: PetType[] = ["cat", "dog", "rabbit", "bird", "fish", "other"];

const EMPTY: ProductInput = {
  brand: "",
  name: "",
  description: "",
  price: 0,
  stock: 0,
  weightGrams: 1000,
  category: "food",
  petCategory: "cat",
};

export default function AdminProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<ProductInput>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // The public catalog endpoint already returns every product, so there is no
      // separate admin listing to keep in sync.
      const { products } = await api.listProducts();
      setProducts(products);
    } catch {
      setError("Could not load the catalog.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function startCreate() {
    setEditingId(null);
    setForm(EMPTY);
    setFormError(null);
    setShowForm(true);
  }

  function startEdit(product: Product) {
    setEditingId(product.id);
    setForm({
      brand: product.brand,
      name: product.name,
      description: product.description,
      price: product.price,
      stock: product.stock,
      weightGrams: product.weightGrams,
      category: product.category,
      petCategory: product.petCategory,
    });
    setFormError(null);
    setShowForm(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      if (editingId) await api.admin.updateProduct(editingId, form);
      else await api.admin.createProduct(form);
      setShowForm(false);
      await load();
    } catch (err) {
      setFormError(
        err instanceof ApiError && err.status === 400
          ? "Check the fields — a name, a weight of at least 1 gram, and a valid category are required."
          : "Could not save this product."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(product: Product) {
    // A hard delete, and orders reference products by id — so this is not reversible
    // from the UI.
    if (
      !window.confirm(
        `Delete "${product.name}" permanently? Past orders will no longer be able to show its name.`
      )
    ) {
      return;
    }
    try {
      await api.admin.deleteProduct(product.id);
      await load();
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 404
          ? "That product was already gone."
          : "Could not delete it."
      );
    }
  }

  /** Stock is the field that changes most, so it gets an inline control. */
  async function adjustStock(product: Product, delta: number) {
    const next = Math.max(0, product.stock + delta);
    if (next === product.stock) return;
    try {
      await api.admin.updateProduct(product.id, {
        brand: product.brand,
        name: product.name,
        description: product.description,
        price: product.price,
        stock: next,
        weightGrams: product.weightGrams,
        category: product.category,
        petCategory: product.petCategory,
      });
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, stock: next } : p))
      );
    } catch {
      setError("Could not update stock.");
      await load();
    }
  }

  return (
    <AdminShell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold">Products</h1>
          <p className="mt-1 text-sm text-ink-500">
            {products.length} in the catalog
          </p>
        </div>
        <button onClick={startCreate} className="btn-primary px-5 py-2.5 text-sm">
          + Add product
        </button>
      </div>

      {error && (
        <p className="mt-5 rounded-xl bg-accent-coral/15 px-4 py-3 text-sm text-accent-coral">
          {error}
        </p>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="mt-6 rounded-3xl bg-white p-6 shadow-card"
        >
          <h2 className="font-display text-xl font-extrabold">
            {editingId ? "Edit product" : "New product"}
          </h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide text-ink-500">
                Name
              </span>
              <input
                required
                maxLength={120}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="field mt-1.5"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide text-ink-500">
                Brand
              </span>
              <input
                maxLength={60}
                value={form.brand}
                onChange={(e) => setForm({ ...form, brand: e.target.value })}
                className="field mt-1.5"
              />
            </label>
          </div>

          <label className="mt-4 block">
            <span className="text-xs font-bold uppercase tracking-wide text-ink-500">
              Description
            </span>
            <textarea
              rows={3}
              maxLength={2000}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="field mt-1.5"
            />
          </label>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide text-ink-500">
                Price (Rp)
              </span>
              <input
                type="number"
                min={0}
                required
                value={form.price}
                onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                className="field mt-1.5"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide text-ink-500">
                Stock
              </span>
              <input
                type="number"
                min={0}
                required
                value={form.stock}
                onChange={(e) => setForm({ ...form, stock: Number(e.target.value) })}
                className="field mt-1.5"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide text-ink-500">
                Weight (grams)
              </span>
              <input
                type="number"
                min={1}
                max={100000}
                required
                value={form.weightGrams}
                onChange={(e) =>
                  setForm({ ...form, weightGrams: Number(e.target.value) })
                }
                className="field mt-1.5"
              />
              {/* Shipping is billed by weight, so this is not optional metadata. */}
              <span className="mt-1 block text-xs text-ink-400">
                Used to quote shipping
              </span>
            </label>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide text-ink-500">
                Category
              </span>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: e.target.value as ProductCategory })
                }
                className="field mt-1.5 capitalize"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide text-ink-500">
                For which pet
              </span>
              <select
                value={form.petCategory}
                onChange={(e) =>
                  setForm({ ...form, petCategory: e.target.value as PetType })
                }
                className="field mt-1.5 capitalize"
              >
                {PET_TYPES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              {/* This is the value the personalised homepage matches on. */}
              <span className="mt-1 block text-xs text-ink-400">
                Decides whose home page shows it
              </span>
            </label>
          </div>

          {formError && (
            <p
              role="alert"
              className="mt-4 rounded-xl bg-accent-coral/15 px-4 py-3 text-sm font-medium text-accent-coral"
            >
              {formError}
            </p>
          )}

          <div className="mt-5 flex gap-3">
            <button type="submit" disabled={saving} className="btn-primary disabled:opacity-60">
              {saving ? "Saving…" : editingId ? "Save changes" : "Create product"}
            </button>
            <button type="button" onClick={() => setShowForm(false)} className="btn-ghost">
              Cancel
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="mt-6 space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-xl bg-white" />
          ))}
        </div>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-3xl bg-white shadow-card">
          <table className="w-full min-w-[46rem] text-sm">
            <thead className="border-b border-cream-200 text-left text-xs uppercase tracking-wide text-ink-400">
              <tr>
                <th className="px-5 py-3">Product</th>
                <th className="px-5 py-3">For</th>
                <th className="px-5 py-3 text-right">Price</th>
                <th className="px-5 py-3 text-right">Weight</th>
                <th className="px-5 py-3 text-center">Stock</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-cream-200">
              {products.map((product) => (
                <tr key={product.id}>
                  <td className="px-5 py-3">
                    <span className="block font-semibold">{product.name}</span>
                    <span className="font-mono text-[11px] uppercase text-ink-400">
                      {product.brand} · {product.category}
                    </span>
                  </td>
                  <td className="px-5 py-3 capitalize">{product.petCategory}</td>
                  <td className="px-5 py-3 text-right">{formatIDR(product.price)}</td>
                  <td className="px-5 py-3 text-right text-ink-500">
                    {product.weightGrams} g
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        onClick={() => void adjustStock(product, -1)}
                        disabled={product.stock === 0}
                        className="grid h-7 w-7 place-items-center rounded-lg bg-cream font-bold disabled:opacity-30"
                        aria-label={`Decrease stock of ${product.name}`}
                      >
                        −
                      </button>
                      <span
                        className={`w-10 text-center font-semibold ${
                          product.stock === 0 ? "text-accent-coral" : ""
                        }`}
                      >
                        {product.stock}
                      </span>
                      <button
                        onClick={() => void adjustStock(product, 1)}
                        className="grid h-7 w-7 place-items-center rounded-lg bg-cream font-bold"
                        aria-label={`Increase stock of ${product.name}`}
                      >
                        +
                      </button>
                    </div>
                  </td>
                  <td className="px-5 py-3 text-right whitespace-nowrap">
                    <button
                      onClick={() => startEdit(product)}
                      className="font-semibold text-brand"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => void handleDelete(product)}
                      className="ml-4 font-semibold text-ink-400 hover:text-accent-coral"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {products.length === 0 && (
            <p className="px-5 py-10 text-center text-ink-400">
              No products yet. Add the first one.
            </p>
          )}
        </div>
      )}
    </AdminShell>
  );
}
