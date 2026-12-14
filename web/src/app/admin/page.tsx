"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { useAuth } from "@/components/AuthProvider";
import { BookingStatusPill } from "@/components/BookingStatusPill";
import { VaccinePill } from "@/components/VaccinePill";
import { api, ApiError } from "@/lib/api";
import {
  formatDay,
  formatIDR,
  formatSlotTime,
  type Booking,
  type PartnerSummary,
} from "@/lib/types";

/** The partner dashboard's front page: what needs the shop today. */
export default function AdminTodayPage() {
  // Staff of one partner shop: no online-shop orders or stock to look after.
  const isStaff = useAuth().user?.role === "partner";
  const [summary, setSummary] = useState<PartnerSummary | null>(null);
  const [queue, setQueue] = useState<Booking[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const s = await api.admin.summary();
      const { bookings } = await api.admin.listBookings({ date: s.date });
      setSummary(s);
      setQueue(bookings.filter((b) => b.status !== "cancelled"));
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 403
          ? "Akun ini tidak punya akses ke dashboard mitra."
          : "Ringkasan gagal dimuat."
      );
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <AdminShell>
      <h1 className="font-display text-3xl font-extrabold">Hari ini</h1>
      {summary && <p className="mt-1 text-sm text-ink-500">{formatDay(summary.date)}</p>}

      {error && <p className="mt-6 alert-error">{error}</p>}
      {!summary && !error && <div className="mt-6 h-32 animate-pulse rounded-lg bg-white" />}

      {summary && (
        <>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label="Booking hari ini"
              value={summary.bookingsToday}
              note={`${summary.bookingsWaiting} belum datang`}
              href={`/admin/bookings?date=${summary.date}`}
            />
            <Stat
              label="Di toko sekarang"
              value={summary.bookingsInShop}
              note={`${summary.bookingsReady} siap dijemput`}
              href="/admin/bookings"
            />
            {isStaff ? (
              <Stat
                label="Pelanggan toko"
                value={summary.customersTotal}
                note="pernah booking di sini"
                href="/admin/customers"
              />
            ) : (
              <Stat
                label="Pesanan perlu dikirim"
                value={summary.ordersToShip}
                note="sudah dibayar"
                href="/admin/orders"
              />
            )}
            <Stat
              label="Masuk online hari ini"
              value={formatIDR(summary.onlineRevenue)}
              note="bayar di toko tidak dihitung"
            />
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-[2fr_1fr]">
            <section className="card rounded-lg p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-extrabold">Antrean hari ini</h2>
                <Link
                  href={`/admin/bookings?date=${summary.date}`}
                  className="text-sm font-semibold text-brand"
                >
                  Kelola booking
                </Link>
              </div>
              {queue.length === 0 ? (
                <p className="mt-4 text-sm text-ink-500">Belum ada booking hari ini.</p>
              ) : (
                <ul className="mt-4 divide-y divide-cream-200">
                  {queue.map((b) => (
                    <li key={b.id} className="flex flex-wrap items-center gap-3 py-3">
                      <span className="w-14 font-display text-lg font-extrabold">
                        {formatSlotTime(b.startsAt)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">
                          {b.pet?.name} · {b.service?.name}
                        </p>
                        {!isStaff && b.service?.partner && (
                          <p className="text-xs text-ink-500">{b.service.partner.name}</p>
                        )}
                        <p className="text-xs text-ink-500">
                          {b.paidAt ? "Lunas online" : "Bayar di tempat"}
                        </p>
                      </div>
                      {b.vaccineStatus && <VaccinePill status={b.vaccineStatus} />}
                      <BookingStatusPill status={b.status} />
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="card rounded-lg p-5">
              {!isStaff && (
                <>
                  <h2 className="font-display text-xl font-extrabold">Stok menipis</h2>
                  <p className="mt-1 text-xs text-ink-500">Sisa {summary.lowStockAt} atau kurang</p>
                  {summary.lowStock.length === 0 ? (
                    <p className="mt-4 text-sm text-ink-500">Semua stok aman.</p>
                  ) : (
                    <ul className="mt-4 space-y-2 text-sm">
                      {summary.lowStock.map((p) => (
                        <li key={p.id} className="flex justify-between gap-3">
                          <span className="truncate">{p.name}</span>
                          <span className={`font-semibold ${p.stock === 0 ? "text-accent-coral" : ""}`}>
                            {p.stock === 0 ? "Habis" : p.stock}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <Link
                    href="/admin/products"
                    className="mt-4 inline-block text-sm font-semibold text-brand"
                  >
                    Atur stok
                  </Link>
                </>
              )}

              <div
                className={`text-sm text-ink-700 ${isStaff ? "" : "mt-6 border-t border-cream-200 pt-4"}`}
              >
                <p>
                  <Link href="/admin/customers" className="font-semibold text-brand">
                    {summary.customersTotal} pelanggan
                  </Link>{" "}
                  {isStaff ? "pernah booking di tokomu" : "terdaftar"}
                </p>
                {summary.servicesInactive > 0 && (
                  <p className="mt-1">
                    <Link href="/admin/services" className="font-semibold text-brand">
                      {summary.servicesInactive} layanan
                    </Link>{" "}
                    sedang nonaktif
                  </p>
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </AdminShell>
  );
}

function Stat({
  label,
  value,
  note,
  href,
}: {
  label: string;
  value: number | string;
  note: string;
  href?: string;
}) {
  const body = (
    <>
      <p className="text-xs font-bold uppercase tracking-wide text-ink-500">{label}</p>
      <p className="mt-2 font-display text-3xl font-extrabold">{value}</p>
      <p className="mt-1 text-sm text-ink-500">{note}</p>
    </>
  );
  return href ? (
    <Link href={href} className="card block rounded-lg p-5 transition hover:shadow-lg">
      {body}
    </Link>
  ) : (
    <div className="card rounded-lg p-5">{body}</div>
  );
}
