"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { useAuth } from "@/components/AuthProvider";
import { api, ApiError } from "@/lib/api";
import {
  PET_TYPE_LABEL,
  SERVICE_KIND_LABEL,
  formatIDR,
  type PartnerRow,
  type PetType,
  type Service,
  type ServiceInput,
  type ServiceKind,
} from "@/lib/types";

const KINDS = Object.keys(SERVICE_KIND_LABEL) as ServiceKind[];
const PET_TYPES = Object.keys(PET_TYPE_LABEL) as PetType[];

const EMPTY: ServiceInput = {
  kind: "grooming",
  name: "",
  description: "",
  price: 0,
  durationMinutes: 60,
  capacity: 1,
  petCategory: "",
  inactive: false,
};

function toInput(s: Service): ServiceInput {
  return {
    kind: s.kind,
    name: s.name,
    description: s.description,
    price: s.price,
    durationMinutes: s.durationMinutes,
    capacity: s.capacity,
    petCategory: s.petCategory,
    inactive: !!s.inactive,
  };
}

/** The shop's bookable services: add, change prices, switch off. */
export default function AdminServicesPage() {
  // The admin runs every shop's services, so they pick the shop for a new one;
  // a shop's staff always add to their own.
  const isAdmin = useAuth().user?.role === "admin";
  const [partners, setPartners] = useState<PartnerRow[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<ServiceInput>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { services } = await api.admin.listServices();
      setServices(services);
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 403
          ? "Akun ini tidak punya akses ke dashboard mitra."
          : "Layanan gagal dimuat."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!isAdmin) return;
    api.admin
      .listPartners()
      .then(({ partners }) => setPartners(partners))
      .catch(() => setError("Daftar toko mitra gagal dimuat."));
  }, [isAdmin]);

  function startCreate() {
    setEditingId(null);
    setForm(isAdmin ? { ...EMPTY, partnerId: partners[0]?.id } : EMPTY);
    setFormError(null);
    setShowForm(true);
  }

  function startEdit(s: Service) {
    setEditingId(s.id);
    setForm(toInput(s));
    setFormError(null);
    setShowForm(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      if (editingId) await api.admin.updateService(editingId, form);
      else await api.admin.createService(form);
      setShowForm(false);
      await load();
    } catch (err) {
      setFormError(
        err instanceof ApiError && err.status === 400
          ? "Cek lagi isiannya. Nama wajib, durasi 15 menit sampai 24 jam, kapasitas 1 sampai 50."
          : "Layanan gagal disimpan."
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggle(s: Service) {
    const next = !s.inactive;
    if (next && !window.confirm(`Nonaktifkan "${s.name}"? Pelanggan tidak bisa booking lagi, booking yang sudah ada tetap jalan.`)) {
      return;
    }
    try {
      await api.admin.updateService(s.id, { ...toInput(s), inactive: next });
      await load();
    } catch {
      setError("Layanan gagal diperbarui.");
    }
  }

  const label = "text-xs font-bold uppercase tracking-wide text-ink-500";

  return (
    <AdminShell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold">Layanan</h1>
          <p className="mt-1 text-sm text-ink-500">
            Harga baru berlaku untuk booking berikutnya. Booking lama tetap pakai harga lama.
          </p>
        </div>
        <button onClick={startCreate} className="btn-primary btn-sm">
          + Tambah layanan
        </button>
      </div>

      {error && <p className="mt-5 alert-error">{error}</p>}

      {showForm && (
        <form onSubmit={handleSubmit} className="mt-6 card rounded-lg p-6">
          <h2 className="font-display text-xl font-extrabold">
            {editingId ? "Ubah layanan" : "Layanan baru"}
          </h2>

          {isAdmin && !editingId && (
            <label className="mt-4 block">
              <span className={label}>Toko mitra</span>
              <select
                required
                value={form.partnerId ?? ""}
                onChange={(e) => setForm({ ...form, partnerId: e.target.value })}
                className="field mt-1.5"
              >
                {partners.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.city && ` · ${p.city}`}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className={label}>Nama</span>
              <input
                required
                maxLength={80}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="field mt-1.5"
              />
            </label>
            <label className="block">
              <span className={label}>Jenis</span>
              <select
                value={form.kind}
                onChange={(e) => setForm({ ...form, kind: e.target.value as ServiceKind })}
                className="field mt-1.5"
              >
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {SERVICE_KIND_LABEL[k]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="mt-4 block">
            <span className={label}>Deskripsi</span>
            <textarea
              rows={2}
              maxLength={500}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="field mt-1.5 h-auto py-3"
            />
          </label>

          <div className="mt-4 grid gap-4 sm:grid-cols-4">
            <label className="block">
              <span className={label}>Harga (Rp)</span>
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
              <span className={label}>Durasi (menit)</span>
              <input
                type="number"
                min={15}
                max={1440}
                required
                value={form.durationMinutes}
                onChange={(e) => setForm({ ...form, durationMinutes: Number(e.target.value) })}
                className="field mt-1.5"
              />
            </label>
            <label className="block">
              <span className={label}>Kapasitas per jam</span>
              <input
                type="number"
                min={1}
                max={50}
                required
                value={form.capacity}
                onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })}
                className="field mt-1.5"
              />
              <span className="mt-1 block text-xs text-ink-400">Jumlah staf atau kandang</span>
            </label>
            <label className="block">
              <span className={label}>Untuk hewan</span>
              <select
                value={form.petCategory}
                onChange={(e) => setForm({ ...form, petCategory: e.target.value as PetType | "" })}
                className="field mt-1.5"
              >
                <option value="">Semua hewan</option>
                {PET_TYPES.map((p) => (
                  <option key={p} value={p}>
                    {PET_TYPE_LABEL[p]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="mt-4 flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              checked={!form.inactive}
              onChange={(e) => setForm({ ...form, inactive: !e.target.checked })}
            />
            Bisa dibooking pelanggan
          </label>

          {formError && (
            <p role="alert" className="mt-4 alert-error">
              {formError}
            </p>
          )}

          <div className="mt-5 flex gap-3">
            <button type="submit" disabled={saving} className="btn-primary disabled:opacity-60">
              {saving ? "Menyimpan…" : editingId ? "Simpan perubahan" : "Buat layanan"}
            </button>
            <button type="button" onClick={() => setShowForm(false)} className="btn-ghost">
              Batal
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="mt-6 h-32 animate-pulse rounded-lg bg-white" />
      ) : (
        <div className="mt-6 overflow-x-auto card rounded-lg">
          <table className="w-full min-w-[44rem] text-sm">
            <thead className="border-b border-cream-200 text-left text-xs uppercase tracking-wide text-ink-400">
              <tr>
                <th className="px-5 py-3">Layanan</th>
                <th className="px-5 py-3">Untuk</th>
                <th className="px-5 py-3 text-right">Harga</th>
                <th className="px-5 py-3 text-right">Durasi</th>
                <th className="px-5 py-3 text-center">Kapasitas</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-cream-200">
              {services.map((s) => (
                <tr key={s.id} className={s.inactive ? "text-ink-400" : ""}>
                  <td className="px-5 py-3">
                    <span className="block font-semibold">{s.name}</span>
                    <span className="font-mono text-[11px] uppercase text-ink-400">
                      {SERVICE_KIND_LABEL[s.kind] ?? s.kind}
                      {s.inactive && " · nonaktif"}
                    </span>
                    {isAdmin && s.partner && (
                      <span className="block text-xs text-ink-500">{s.partner.name}</span>
                    )}
                  </td>
                  <td className="px-5 py-3">
                    {s.petCategory ? PET_TYPE_LABEL[s.petCategory] : "Semua"}
                  </td>
                  <td className="px-5 py-3 text-right">{formatIDR(s.price)}</td>
                  <td className="px-5 py-3 text-right">{s.durationMinutes} menit</td>
                  <td className="px-5 py-3 text-center">{s.capacity}</td>
                  <td className="whitespace-nowrap px-5 py-3 text-right">
                    <button onClick={() => startEdit(s)} className="font-semibold text-brand">
                      Ubah
                    </button>
                    <button
                      onClick={() => void toggle(s)}
                      className="ml-4 font-semibold text-ink-400 hover:text-ink"
                    >
                      {s.inactive ? "Aktifkan" : "Nonaktifkan"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {services.length === 0 && (
            <p className="px-5 py-10 text-center text-ink-400">
              Belum ada layanan. Tambahkan yang pertama.
            </p>
          )}
        </div>
      )}
    </AdminShell>
  );
}
