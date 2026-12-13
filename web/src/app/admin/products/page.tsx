"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { api, ApiError, type ProductInput } from "@/lib/api";
import {
  CATEGORY_LABEL,
  PET_TYPE_LABEL,
  formatIDR,
  type PetType,
  type Product,
  type ProductCategory,
} from "@/lib/types";

/** Product management (PRD §4): add, edit, update stock, delete. */
const CATEGORIES = Object.keys(CATEGORY_LABEL) as ProductCategory[];
const PET_TYPES = Object.keys(PET_TYPE_LABEL) as PetType[];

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
      setError("Katalog gagal dimuat.");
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
          ? "Cek lagi isiannya. Nama, berat minimal 1 gram, dan kategori yang valid wajib diisi."
          : "Produk gagal disimpan."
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
        `Hapus "${product.name}" selamanya? Pesanan lama tidak akan bisa menampilkan namanya lagi.`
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
          ? "Produk itu sudah terhapus."
          : "Produk gagal dihapus."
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
      setError("Stok gagal diperbarui.");
      await load();
    }
  }

  return (
    <AdminShell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold">Produk</h1>
          <p className="mt-1 text-sm text-ink-500">
            {products.length} in the catalog
          </p>
        </div>
        <button onClick={startCreate} className="btn-primary btn-sm">
          + Add product
        </button>
      </div>

      {error && (
        <p className="mt-5 rounded-sm bg-accent-coral/15 px-4 py-3 text-sm text-accent-coral">
          {error}
        </p>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="mt-6 rounded-lg bg-white p-6 shadow-card"
        >
          <h2 className="font-display text-xl font-extrabold">
            {editingId ? "Ubah produk" : "Produk baru"}
          </h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide text-ink-500">
                Nama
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
                Merek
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
              Deskripsi
            </span>
            <textarea
              rows={3}
              maxLength={2000}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="field mt-1.5 h-auto py-3"
            />
          </label>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide text-ink-500">
                Harga (Rp)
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
                Stok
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
                Berat (gram)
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
                Dipakai untuk menghitung ongkir
              </span>
            </label>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide text-ink-500">
                Kategori
              </span>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: e.target.value as ProductCategory })
                }
                className="field mt-1.5"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABEL[c]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide text-ink-500">
                Untuk hewan apa
              </span>
              <select
                value={form.petCategory}
                onChange={(e) =>
                  setForm({ ...form, petCategory: e.target.value as PetType })
                }
                className="field mt-1.5"
              >
                {PET_TYPES.map((p) => (
                  <option key={p} value={p}>
                    {PET_TYPE_LABEL[p]}
                  </option>
                ))}
              </select>
              {/* This is the value the personalised homepage matches on. */}
              <span className="mt-1 block text-xs text-ink-400">
                Menentukan beranda siapa yang menampilkannya
              </span>
            </label>
          </div>

          {formError && (
            <p
              role="alert"
              className="mt-4 rounded-sm bg-accent-coral/15 px-4 py-3 text-sm font-medium text-accent-coral"
            >
              {formError}
            </p>
          )}

          <div className="mt-5 flex gap-3">
            <button type="submit" disabled={saving} className="btn-primary disabled:opacity-60">
              {saving ? "Menyimpan…" : editingId ? "Simpan perubahan" : "Buat produk"}
            </button>
            <button type="button" onClick={() => setShowForm(false)} className="btn-ghost">
              Batal
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="mt-6 space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-sm bg-white" />
          ))}
        </div>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-lg bg-white shadow-card">
          <table className="w-full min-w-[46rem] text-sm">
            <thead className="border-b border-cream-200 text-left text-xs uppercase tracking-wide text-ink-400">
              <tr>
                <th className="px-5 py-3">Produk</th>
                <th className="px-5 py-3">Untuk</th>
                <th className="px-5 py-3 text-right">Harga</th>
                <th className="px-5 py-3 text-right">Berat</th>
                <th className="px-5 py-3 text-center">Stok</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-cream-200">
              {products.map((product) => (
                <tr key={product.id}>
                  <td className="px-5 py-3">
                    <span className="block font-semibold">{product.name}</span>
                    <span className="font-mono text-[11px] uppercase text-ink-400">
                      {product.brand} · {CATEGORY_LABEL[product.category] ?? product.category}
                    </span>
                  </td>
                  <td className="px-5 py-3">{PET_TYPE_LABEL[product.petCategory] ?? product.petCategory}</td>
                  <td className="px-5 py-3 text-right">{formatIDR(product.price)}</td>
                  <td className="px-5 py-3 text-right text-ink-500">
                    {product.weightGrams} g
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        onClick={() => void adjustStock(product, -1)}
                        disabled={product.stock === 0}
                        className="grid h-7 w-7 place-items-center rounded-sm bg-cream font-bold disabled:opacity-30"
                        aria-label={`Kurangi stok ${product.name}`}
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
                        className="grid h-7 w-7 place-items-center rounded-sm bg-cream font-bold"
                        aria-label={`Tambah stok ${product.name}`}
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
                      Ubah
                    </button>
                    <button
                      onClick={() => void handleDelete(product)}
                      className="ml-4 font-semibold text-ink-400 hover:text-accent-coral"
                    >
                      Hapus
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {products.length === 0 && (
            <p className="px-5 py-10 text-center text-ink-400">
              Belum ada produk. Tambahkan yang pertama.
            </p>
          )}
        </div>
      )}
    </AdminShell>
  );
}
