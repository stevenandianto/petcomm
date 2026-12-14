"use client";

import Link from "next/link";
import { CalendarCheck } from "lucide-react";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { BookingStatusPill } from "@/components/BookingStatusPill";
import { VaccinePill } from "@/components/VaccinePill";
import { api, ApiError } from "@/lib/api";
import { formatIDR, formatSlotDate, formatSlotTime, type Booking } from "@/lib/types";

function BookingsList() {
  const newId = useSearchParams().get("new");
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const { bookings } = await api.listBookings();
      setBookings(bookings);
      setError(null);
    } catch {
      setError("Booking-mu gagal dimuat.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function cancel(id: string) {
    if (!window.confirm("Batalkan booking ini?")) return;
    setCancelling(id);
    try {
      await api.cancelBooking(id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Booking gagal dibatalkan.");
    } finally {
      setCancelling(null);
      await load();
    }
  }

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="font-display text-4xl font-extrabold">Booking-mu</h1>

        {newId && (
          <p className="mt-5 rounded-sm bg-accent-mint px-4 py-3 text-sm font-semibold text-mint-700">
            Booking terkonfirmasi. Bayar di tempat waktu kamu datang.
          </p>
        )}
        {loading && <div className="mt-6 h-28 animate-pulse rounded-md bg-cream" />}
        {error && <p className="mt-6 alert-error">{error}</p>}

        {!loading && !error && bookings.length === 0 && (
          <div className="mt-8 card rounded-lg p-10 text-center">
            <CalendarCheck size={48} aria-hidden className="mx-auto text-brand" />
            <p className="mt-4 font-display text-2xl font-extrabold">Belum ada booking.</p>
            <Link href="/services" className="btn-primary mt-6 inline-flex">
              Lihat layanan
            </Link>
          </div>
        )}

        <ul className="mt-6 space-y-3">
          {bookings.map((b) => (
            <li
              key={b.id}
              className={`card p-5 ${b.id === newId ? "ring-2 ring-brand" : ""}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-display text-lg font-extrabold">
                    {b.service?.name ?? "Layanan"}
                  </p>
                  <p className="mt-1 text-sm text-ink-500">
                    {b.pet?.name ? `${b.pet.name} · ` : ""}
                    {formatSlotDate(b.startsAt)}, jam {formatSlotTime(b.startsAt)}
                  </p>
                  {b.status === "confirmed" && b.vaccineStatus && (
                    <Link href={b.petId ? `/passport/${b.petId}` : "/passport"} className="mt-2 inline-block">
                      <VaccinePill status={b.vaccineStatus} />
                    </Link>
                  )}
                </div>
                <BookingStatusPill status={b.status} />
              </div>
              <div className="mt-3 flex items-center justify-between text-sm">
                <span className="text-ink-500">{formatIDR(b.price)} · bayar di tempat</span>
                {b.status === "confirmed" && new Date(b.startsAt) > new Date() && (
                  <button
                    onClick={() => void cancel(b.id)}
                    disabled={cancelling === b.id}
                    className="font-semibold text-ink-400 hover:text-ink"
                  >
                    {cancelling === b.id ? "Membatalkan…" : "Batalkan"}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}

export default function BookingsPage() {
  // useSearchParams needs a Suspense boundary for this route to prerender.
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <BookingsList />
    </Suspense>
  );
}
