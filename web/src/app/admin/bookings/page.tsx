"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { BookingStatusPill } from "@/components/BookingStatusPill";
import { VaccinePill } from "@/components/VaccinePill";
import { api, ApiError } from "@/lib/api";
import {
  formatIDR,
  formatSlotDate,
  formatSlotTime,
  todayInJakarta,
  type Booking,
  type BookingStatus,
} from "@/lib/types";

const FILTERS: { key: BookingStatus | "all"; label: string }[] = [
  { key: "confirmed", label: "Akan datang" },
  { key: "checked_in", label: "Check-in" },
  { key: "in_progress", label: "Dikerjakan" },
  { key: "ready_for_pickup", label: "Siap dijemput" },
  { key: "completed", label: "Selesai" },
  { key: "cancelled", label: "Dibatalkan" },
  { key: "all", label: "Semua" },
];

/** The button for each step names what the shop is doing, not the status it sets. */
const NEXT_ACTION: Partial<Record<BookingStatus, string>> = {
  confirmed: "Check-in",
  checked_in: "Mulai dikerjakan",
  in_progress: "Siap dijemput",
  ready_for_pickup: "Sudah dijemput",
};

/** The shop's booking queue (PRD Flow 3 statuses), soonest first. */
export default function AdminBookingsPage() {
  // useSearchParams (the ?date= from the "Hari ini" page) needs a Suspense boundary
  // for the static build.
  return (
    <Suspense fallback={null}>
      <AdminBookings />
    </Suspense>
  );
}

function AdminBookings() {
  const searchParams = useSearchParams();
  const [date, setDate] = useState(searchParams.get("date") ?? "");
  const [filter, setFilter] = useState<BookingStatus | "all">(
    searchParams.get("date") ? "all" : "confirmed"
  );
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { bookings } = await api.admin.listBookings({
        status: filter === "all" ? undefined : filter,
        date: date || undefined,
      });
      setBookings(bookings);
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 403
          ? "Akun ini tidak punya akses ke dashboard mitra."
          : "Booking gagal dimuat."
      );
    } finally {
      setLoading(false);
    }
  }, [filter, date]);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(id: string, action: "advance" | "cancel") {
    if (action === "cancel" && !window.confirm("Batalkan booking ini?")) return;
    setBusy(id);
    try {
      if (action === "advance") await api.admin.advanceBooking(id);
      else await api.admin.cancelBooking(id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Booking gagal diperbarui.");
    } finally {
      setBusy(null);
      await load();
    }
  }

  return (
    <AdminShell>
      <h1 className="font-display text-3xl font-extrabold">Booking</h1>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm font-semibold text-ink-700">
          Tanggal
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="field h-10 w-auto"
          />
        </label>
        <button
          onClick={() => setDate(todayInJakarta())}
          className="btn-ghost btn-sm"
        >
          Hari ini
        </button>
        {date && (
          <button onClick={() => setDate("")} className="btn-ghost btn-sm">
            Semua tanggal
          </button>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
              filter === f.key ? "bg-ink text-white" : "bg-white text-ink-700 shadow-card"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error && <p className="mt-6 alert-error">{error}</p>}
      {loading && <div className="mt-6 h-28 animate-pulse rounded-md bg-cream" />}
      {!loading && bookings.length === 0 && (
        <p className="mt-6 text-ink-500">Nggak ada booking di sini.</p>
      )}

      <ul className="mt-6 space-y-3">
        {bookings.map((b) => (
          <li key={b.id} className="card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-display text-lg font-extrabold">
                  {formatSlotDate(b.startsAt)}, {formatSlotTime(b.startsAt)}
                </p>
                <p className="mt-1 text-sm text-ink-500">
                  {b.service?.name} · {b.pet?.name} · {formatIDR(b.price)} ·{" "}
                  {b.paidAt ? (
                    <span className="font-semibold text-mint-700">Lunas online</span>
                  ) : (
                    "bayar di tempat"
                  )}
                </p>
                {b.service?.partner && (
                  <p className="mt-1 text-xs text-ink-400">{b.service.partner.name}</p>
                )}
                {b.paidAt && b.status === "cancelled" && (
                  <p className="mt-1 text-sm font-semibold text-accent-coral">
                    Dibatalkan setelah dibayar: perlu refund.
                  </p>
                )}
                {b.vaccineStatus && (
                  <div className="mt-2">
                    <VaccinePill status={b.vaccineStatus} />
                  </div>
                )}
                {b.note && <p className="mt-2 text-sm text-ink-700">“{b.note}”</p>}
                {/* Orders the customer collects at this visit (PRD "Ambil Sekalian Grooming"). */}
                {b.pickupOrders && b.pickupOrders.length > 0 && (
                  <div className="mt-2 rounded-md bg-brand-50 px-3 py-2 text-sm">
                    <p className="font-semibold">Serahkan pesanan saat datang:</p>
                    <ul className="text-ink-700">
                      {b.pickupOrders.map((o) => (
                        <li key={o.id}>
                          {(o.items ?? []).map((i) => `${i.quantity}× ${i.productName ?? "Produk"}`).join(", ")}
                          {o.status === "waiting_for_payment" && " (belum dibayar)"}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
              <BookingStatusPill status={b.status} />
            </div>
            {(NEXT_ACTION[b.status] || b.status === "confirmed") && (
              <div className="mt-4 flex gap-3">
                {NEXT_ACTION[b.status] && (
                  <button
                    onClick={() => void act(b.id, "advance")}
                    disabled={busy === b.id}
                    className="btn-primary btn-sm"
                  >
                    {NEXT_ACTION[b.status]}
                  </button>
                )}
                {b.status === "confirmed" && (
                  <button
                    onClick={() => void act(b.id, "cancel")}
                    disabled={busy === b.id}
                    className="btn-ghost btn-sm"
                  >
                    Batalkan
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </AdminShell>
  );
}
