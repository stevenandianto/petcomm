"use client";

import { useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { useAuth } from "@/components/AuthProvider";
import { DueBadge } from "@/components/DueBadge";
import { VaccinePill } from "@/components/VaccinePill";
import { api, ApiError } from "@/lib/api";
import { PET_TYPE_LABEL, formatIDR, formatSlotDate, type Customer } from "@/lib/types";

/** The customer database (PRD §3): who they are, their pets and their history. */
export default function AdminCustomersPage() {
  // Staff see people who booked with their shop; online-shop orders stay with the admin.
  const isStaff = useAuth().user?.role === "partner";
  const [query, setQuery] = useState("");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [limit, setLimit] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Debounced so each keystroke doesn't fire a search.
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.admin.listCustomers(query.trim());
        setCustomers(res.customers);
        setLimit(res.limit);
        setError(null);
      } catch (err) {
        setError(
          err instanceof ApiError && err.status === 403
            ? "Akun ini tidak punya akses ke dashboard mitra."
            : "Pelanggan gagal dimuat."
        );
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  return (
    <AdminShell>
      <h1 className="font-display text-3xl font-extrabold">Pelanggan</h1>

      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Cari nama, email, atau nomor HP"
        className="field mt-5 max-w-md"
      />

      {error && <p className="mt-6 alert-error">{error}</p>}
      {loading && customers.length === 0 && (
        <div className="mt-6 h-28 animate-pulse rounded-lg bg-white" />
      )}
      {!loading && customers.length === 0 && !error && (
        <p className="mt-6 text-ink-500">
          {query ? "Nggak ada pelanggan yang cocok." : "Belum ada pelanggan."}
        </p>
      )}
      {customers.length >= limit && limit > 0 && (
        <p className="mt-4 text-sm text-ink-500">
          Menampilkan {limit} pelanggan terbaru. Cari untuk menemukan yang lain.
        </p>
      )}

      <ul className="mt-6 space-y-3">
        {customers.map((c) => (
          <li key={c.id} className="card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-display text-lg font-extrabold">{c.name}</p>
                <p className="mt-1 text-sm text-ink-500">
                  {[c.phone, c.email, c.city].filter(Boolean).join(" · ")}
                </p>
              </div>
              <div className="text-right text-sm text-ink-700">
                <p>
                  {c.bookings} booking
                  {!isStaff && ` · ${c.orders} pesanan`}
                  {!isStaff && c.spent > 0 && ` · ${formatIDR(c.spent)}`}
                </p>
                <p className="mt-1 text-xs text-ink-500">
                  {c.lastVisitAt
                    ? `Terakhir datang ${formatSlotDate(c.lastVisitAt)}`
                    : "Belum pernah datang"}
                </p>
              </div>
            </div>

            {c.pets.length > 0 && (
              <ul className="mt-4 space-y-2 border-t border-cream-200 pt-3">
                {c.pets.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-semibold">{p.name}</span>
                    <span className="text-ink-500">
                      {PET_TYPE_LABEL[p.petType] ?? p.petType}
                      {p.breed && ` · ${p.breed}`}
                    </span>
                    <VaccinePill status={p.vaccineStatus} />
                    {p.nextDueOn && <DueBadge nextDueOn={p.nextDueOn} />}
                    {p.allergies && (
                      <span className="text-xs font-semibold text-accent-coral">
                        Alergi: {p.allergies}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </AdminShell>
  );
}
