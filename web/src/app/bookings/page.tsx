"use client";

import Link from "next/link";
import { CalendarCheck, ShoppingBag } from "lucide-react";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { BookingStatusPill } from "@/components/BookingStatusPill";
import { VaccinePill } from "@/components/VaccinePill";
import { api, ApiError } from "@/lib/api";
import { canPickupAt, rememberPickup } from "@/lib/pickup";
import { formatIDR, formatSlotDate, formatSlotTime, shopLabel, type Booking } from "@/lib/types";

function BookingsList() {
  const params = useSearchParams();
  const newId = params.get("new");
  // Midtrans sends the customer back here with the transaction status appended.
  const returned = params.get("transaction_status");
  const [paying, setPaying] = useState<string | null>(null);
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

  async function pay(id: string) {
    setPaying(id);
    setError(null);
    try {
      const { redirectUrl } = await api.payBooking(id);
      window.location.href = redirectUrl;
    } catch (err) {
      if (err instanceof ApiError && err.status === 503) {
        setError("Pembayaran online belum diatur di server ini. Bayar di tempat dulu, ya.");
      } else {
        setError(err instanceof ApiError ? err.message : "Pembayaran gagal dimulai.");
      }
      setPaying(null);
    }
  }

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
            Booking terkonfirmasi. Bayar sekarang di bawah, atau di tempat waktu kamu datang. Butuh
            pakan atau pasir? Belanja sekarang dan ambil sekalian, gratis ongkir.
          </p>
        )}
        {(returned === "settlement" || returned === "capture") && (
          <p className="mt-5 rounded-sm bg-accent-mint px-4 py-3 text-sm font-semibold text-mint-700">
            Pembayaran diterima. Status lunas muncul begitu Midtrans mengonfirmasi.
          </p>
        )}
        {returned === "pending" && (
          <p className="mt-5 rounded-sm bg-accent-gold/30 px-4 py-3 text-sm font-semibold text-ink">
            Pembayaran belum selesai. Selesaikan sesuai instruksi Midtrans, lalu cek lagi di sini.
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
                  {b.service?.partner && (
                    <p className="text-sm font-semibold text-ink-700">{shopLabel(b.service.partner)}</p>
                  )}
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
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                {b.paidAt ? (
                  <span className="font-semibold text-mint-700">{formatIDR(b.price)} · Lunas</span>
                ) : (
                  <span className="text-ink-500">{formatIDR(b.price)} · belum dibayar</span>
                )}
                {b.status === "confirmed" && new Date(b.startsAt) > new Date() && (
                  <div className="flex items-center gap-4">
                    {!b.paidAt && (
                      <button
                        onClick={() => void cancel(b.id)}
                        disabled={cancelling === b.id}
                        className="font-semibold text-ink-400 hover:text-ink"
                      >
                        {cancelling === b.id ? "Membatalkan…" : "Batalkan"}
                      </button>
                    )}
                    {!b.paidAt && (
                      <button
                        onClick={() => void pay(b.id)}
                        disabled={paying === b.id}
                        className="btn-primary btn-sm"
                      >
                        {paying === b.id ? "Membuka pembayaran…" : "Bayar sekarang"}
                      </button>
                    )}
                  </div>
                )}
              </div>
              {canPickupAt(b) && (
                <div className="mt-3 rounded-md bg-brand-50 px-4 py-3 text-sm">
                  {b.pickupOrders && b.pickupOrders.length > 0 && (
                    <div className="mb-2">
                      <p className="font-semibold">Diambil saat kamu datang:</p>
                      <ul className="mt-1 text-ink-700">
                        {b.pickupOrders.map((o) => (
                          <li key={o.id}>
                            <Link href={`/orders/${o.id}`} className="hover:underline">
                              {(o.items ?? [])
                                .map((i) => `${i.quantity}× ${i.productName ?? "Produk"}`)
                                .join(", ")}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <Link
                    href={b.pet?.petType ? `/products?pet=${b.pet.petType}` : "/products"}
                    onClick={() => rememberPickup(b.id)}
                    className="inline-flex items-center gap-1.5 font-semibold text-brand"
                  >
                    <ShoppingBag size={16} aria-hidden />
                    Belanja, ambil saat datang (gratis ongkir)
                  </Link>
                </div>
              )}
              {b.paidAt && b.status === "confirmed" && (
                <p className="mt-2 text-xs text-ink-500">
                  Sudah dibayar. Mau batal? Hubungi toko untuk refund.
                </p>
              )}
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
