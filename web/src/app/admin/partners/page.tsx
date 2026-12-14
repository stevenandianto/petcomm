"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { api, ApiError } from "@/lib/api";
import type { PartnerRow } from "@/lib/types";

type ShopForm = { name: string; city: string; address: string };
type StaffForm = { name: string; email: string; password: string };

const EMPTY_SHOP: ShopForm = { name: "", city: "", address: "" };
const EMPTY_STAFF: StaffForm = { name: "", email: "", password: "" };
const label = "text-xs font-bold uppercase tracking-wide text-ink-500";

/** Admin only: the partner shops on the platform and each shop's staff logins. */
export default function AdminPartnersPage() {
  const [partners, setPartners] = useState<PartnerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // One shop form, for a new shop (editingId null) or an existing one.
  const [showShopForm, setShowShopForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [shop, setShop] = useState<ShopForm>(EMPTY_SHOP);
  // The shop whose "add staff" form is open.
  const [staffFor, setStaffFor] = useState<string | null>(null);
  const [staff, setStaff] = useState<StaffForm>(EMPTY_STAFF);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const { partners } = await api.admin.listPartners();
      setPartners(partners);
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 403
          ? "Halaman ini cuma untuk admin PetCommerce."
          : "Toko mitra gagal dimuat."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function openShopForm(p?: PartnerRow) {
    setEditingId(p?.id ?? null);
    setShop(p ? { name: p.name, city: p.city, address: p.address } : EMPTY_SHOP);
    setStaffFor(null);
    setFormError(null);
    setShowShopForm(true);
  }

  function openStaffForm(partnerId: string) {
    setStaffFor(partnerId);
    setStaff(EMPTY_STAFF);
    setShowShopForm(false);
    setFormError(null);
  }

  async function saveShop(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      if (editingId) await api.admin.updatePartner(editingId, shop);
      else await api.admin.createPartner(shop);
      setShowShopForm(false);
      await load();
    } catch {
      setFormError("Toko gagal disimpan. Nama wajib diisi.");
    } finally {
      setSaving(false);
    }
  }

  async function saveStaff(e: React.FormEvent) {
    e.preventDefault();
    if (!staffFor) return;
    setSaving(true);
    setFormError(null);
    try {
      await api.admin.addStaff(staffFor, staff);
      setStaffFor(null);
      await load();
    } catch (err) {
      setFormError(
        err instanceof ApiError && err.status === 409
          ? "Email ini sudah punya akun. Pakai email lain untuk akun staf."
          : "Akun staf gagal dibuat. Kata sandi minimal 8 karakter."
      );
    } finally {
      setSaving(false);
    }
  }

  async function removeStaff(p: PartnerRow, s: PartnerRow["staff"][number]) {
    if (!window.confirm(`Cabut akses ${s.name} (${s.email}) ke dashboard ${p.name}?`)) return;
    try {
      await api.admin.removeStaff(p.id, s.id);
      await load();
    } catch {
      setError("Akses staf gagal dicabut.");
    }
  }

  return (
    <AdminShell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold">Toko mitra</h1>
          <p className="mt-1 text-sm text-ink-500">
            Staf toko masuk dengan akunnya sendiri dan cuma lihat booking, layanan dan
            pelanggan tokonya.
          </p>
        </div>
        <button onClick={() => openShopForm()} className="btn-primary btn-sm">
          + Tambah toko
        </button>
      </div>

      {error && <p className="mt-5 alert-error">{error}</p>}

      {showShopForm && (
        <form onSubmit={saveShop} className="mt-6 card rounded-lg p-6">
          <h2 className="font-display text-xl font-extrabold">
            {editingId ? "Ubah toko" : "Toko baru"}
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className={label}>Nama toko</span>
              <input
                required
                maxLength={80}
                value={shop.name}
                onChange={(e) => setShop({ ...shop, name: e.target.value })}
                className="field mt-1.5"
              />
            </label>
            <label className="block">
              <span className={label}>Kota</span>
              <input
                maxLength={80}
                value={shop.city}
                onChange={(e) => setShop({ ...shop, city: e.target.value })}
                className="field mt-1.5"
              />
            </label>
          </div>
          <label className="mt-4 block">
            <span className={label}>Alamat</span>
            <input
              maxLength={300}
              value={shop.address}
              onChange={(e) => setShop({ ...shop, address: e.target.value })}
              className="field mt-1.5"
            />
          </label>
          {formError && (
            <p role="alert" className="mt-4 alert-error">
              {formError}
            </p>
          )}
          <div className="mt-5 flex gap-3">
            <button type="submit" disabled={saving} className="btn-primary disabled:opacity-60">
              {saving ? "Menyimpan…" : editingId ? "Simpan perubahan" : "Buat toko"}
            </button>
            <button type="button" onClick={() => setShowShopForm(false)} className="btn-ghost">
              Batal
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="mt-6 h-32 animate-pulse rounded-lg bg-white" />
      ) : (
        <ul className="mt-6 space-y-3">
          {partners.map((p) => (
            <li key={p.id} className="card rounded-lg p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-display text-lg font-extrabold">{p.name}</p>
                  <p className="mt-1 text-sm text-ink-500">
                    {[p.address, p.city].filter(Boolean).join(", ") || "Alamat belum diisi"}
                  </p>
                  <p className="mt-1 text-xs text-ink-400">{p.services} layanan aktif</p>
                </div>
                <div className="flex gap-4 text-sm">
                  <button onClick={() => openShopForm(p)} className="font-semibold text-brand">
                    Ubah
                  </button>
                  <button onClick={() => openStaffForm(p.id)} className="font-semibold text-brand">
                    + Akun staf
                  </button>
                </div>
              </div>

              <div className="mt-4 border-t border-cream-200 pt-3">
                <p className={label}>Staf</p>
                {p.staff.length === 0 ? (
                  <p className="mt-2 text-sm text-ink-500">Belum ada akun staf.</p>
                ) : (
                  <ul className="mt-2 space-y-1.5 text-sm">
                    {p.staff.map((s) => (
                      <li key={s.id} className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          <strong>{s.name}</strong> <span className="text-ink-500">{s.email}</span>
                        </span>
                        <button
                          onClick={() => void removeStaff(p, s)}
                          className="text-xs font-semibold text-ink-400 hover:text-accent-coral"
                        >
                          Cabut akses
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {staffFor === p.id && (
                <form onSubmit={saveStaff} className="mt-4 rounded-md bg-cream p-4">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className="block">
                      <span className={label}>Nama</span>
                      <input
                        required
                        maxLength={80}
                        value={staff.name}
                        onChange={(e) => setStaff({ ...staff, name: e.target.value })}
                        className="field mt-1.5"
                      />
                    </label>
                    <label className="block">
                      <span className={label}>Email</span>
                      <input
                        required
                        type="email"
                        value={staff.email}
                        onChange={(e) => setStaff({ ...staff, email: e.target.value })}
                        className="field mt-1.5"
                      />
                    </label>
                    <label className="block">
                      <span className={label}>Kata sandi awal</span>
                      <input
                        required
                        type="password"
                        minLength={8}
                        maxLength={72}
                        autoComplete="new-password"
                        value={staff.password}
                        onChange={(e) => setStaff({ ...staff, password: e.target.value })}
                        className="field mt-1.5"
                      />
                    </label>
                  </div>
                  <p className="mt-2 text-xs text-ink-500">
                    Kasih tahu kata sandinya langsung ke staf, bukan lewat chat grup.
                  </p>
                  {formError && (
                    <p role="alert" className="mt-3 alert-error">
                      {formError}
                    </p>
                  )}
                  <div className="mt-3 flex gap-3">
                    <button type="submit" disabled={saving} className="btn-primary btn-sm disabled:opacity-60">
                      {saving ? "Membuat…" : "Buat akun staf"}
                    </button>
                    <button type="button" onClick={() => setStaffFor(null)} className="btn-ghost btn-sm">
                      Batal
                    </button>
                  </div>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </AdminShell>
  );
}
