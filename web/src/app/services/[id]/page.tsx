"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { useAuth } from "@/components/AuthProvider";
import { api, ApiError } from "@/lib/api";
import {
  formatIDR,
  shopLabel,
  formatSlotDate,
  formatSlotTime,
  PET_TYPE_LABEL,
  type Pet,
  type Service,
  type Slot,
} from "@/lib/types";

/** The next 14 days as YYYY-MM-DD in Jakarta, the shop's time zone. */
function nextDays(count: number): string[] {
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" });
  return Array.from({ length: count }, (_, i) => fmt.format(new Date(Date.now() + i * 86_400_000)));
}

function dayLabel(date: string) {
  return new Date(`${date}T12:00:00+07:00`).toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

/** PRD Flow 3: pick the pet, the day and a free slot, then book. */
export default function BookServicePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user, status } = useAuth();
  const days = useMemo(() => nextDays(14), []);

  const [service, setService] = useState<Service | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pets, setPets] = useState<Pet[]>([]);
  const [petId, setPetId] = useState("");
  const [date, setDate] = useState(days[0]);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [startsAt, setStartsAt] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .listServices()
      .then(({ services }) => {
        const found = services.find((s) => s.id === id);
        if (found) setService(found);
        else setLoadError("Layanan ini nggak ditemukan.");
      })
      .catch(() => setLoadError("Layanan gagal dimuat."));
  }, [id]);

  useEffect(() => {
    if (!user) return;
    api.listPets().then(({ pets }) => setPets(pets)).catch(() => setPets([]));
  }, [user]);

  const eligiblePets = useMemo(
    () => pets.filter((p) => !service?.petCategory || p.petType === service.petCategory),
    [pets, service]
  );

  useEffect(() => {
    if (eligiblePets.length > 0 && !eligiblePets.some((p) => p.id === petId)) {
      setPetId(eligiblePets[0].id);
    }
  }, [eligiblePets, petId]);

  useEffect(() => {
    setSlots(null);
    setStartsAt("");
    api
      .serviceSlots(id, date)
      .then(({ slots }) => setSlots(slots))
      .catch(() => setSlots([]));
  }, [id, date]);

  async function book() {
    setError(null);
    setSubmitting(true);
    try {
      const { booking } = await api.createBooking({
        serviceId: id,
        petId,
        startsAt,
        note: note.trim() || undefined,
      });
      router.push(`/bookings?new=${booking.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Booking gagal dibuat. Coba lagi, ya.");
      if (err instanceof ApiError && err.status === 409) {
        api.serviceSlots(id, date).then(({ slots }) => setSlots(slots)).catch(() => {});
        setStartsAt("");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <Link href="/services" className="text-sm font-semibold text-brand">
          ← Semua layanan
        </Link>

        {loadError && <p className="mt-6 alert-error">{loadError}</p>}
        {!service && !loadError && <div className="mt-6 h-28 animate-pulse rounded-md bg-cream" />}

        {service && (
          <>
            <h1 className="mt-3 font-display text-4xl font-extrabold">{service.name}</h1>
            {service.partner && (
              <p className="mt-1 font-semibold text-ink-700">
                di {shopLabel(service.partner)}
                {service.partner.address && (
                  <span className="block text-sm font-normal text-ink-500">
                    {service.partner.address}
                  </span>
                )}
              </p>
            )}
            <p className="mt-2 text-ink-500">{service.description}</p>
            <p className="mt-2 font-display text-xl font-extrabold">
              {formatIDR(service.price)}{" "}
              <span className="text-sm font-medium text-ink-500">· bayar online atau di tempat</span>
            </p>

            <section className="mt-8">
              <h2 className="font-display text-lg font-extrabold">1. Hewan</h2>
              {status === "loading" ? (
                <div className="mt-3 h-12 animate-pulse rounded-md bg-cream" />
              ) : !user ? (
                <p className="mt-3 text-sm text-ink-500">
                  <Link href="/signin" className="font-semibold text-brand">
                    Masuk
                  </Link>{" "}
                  dulu untuk booking.
                </p>
              ) : eligiblePets.length === 0 ? (
                <p className="mt-3 text-sm text-ink-500">
                  {service.petCategory
                    ? `Layanan ini untuk ${PET_TYPE_LABEL[service.petCategory].toLowerCase()}. `
                    : ""}
                  <Link href="/pet-profile" className="font-semibold text-brand">
                    Tambah profil hewan
                  </Link>{" "}
                  dulu, ya.
                </p>
              ) : (
                <div className="mt-3 flex flex-wrap gap-2">
                  {eligiblePets.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => setPetId(p.id)}
                      className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                        petId === p.id ? "bg-brand text-white" : "bg-white text-ink-700 shadow-card"
                      }`}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="mt-8">
              <h2 className="font-display text-lg font-extrabold">2. Tanggal</h2>
              <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                {days.map((d) => (
                  <button
                    key={d}
                    onClick={() => setDate(d)}
                    className={`shrink-0 rounded-sm px-3 py-2 text-sm font-semibold transition ${
                      date === d ? "bg-ink text-white" : "bg-white text-ink-700 shadow-card"
                    }`}
                  >
                    {dayLabel(d)}
                  </button>
                ))}
              </div>
            </section>

            <section className="mt-8">
              <h2 className="font-display text-lg font-extrabold">3. Jam</h2>
              {slots === null ? (
                <div className="mt-3 h-12 animate-pulse rounded-md bg-cream" />
              ) : slots.length === 0 ? (
                <p className="mt-3 text-sm text-ink-500">Nggak ada jam tersisa di hari ini.</p>
              ) : (
                <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-8">
                  {slots.map((s) => (
                    <button
                      key={s.startsAt}
                      disabled={s.available === 0}
                      onClick={() => setStartsAt(s.startsAt)}
                      className={`rounded-sm py-2 text-sm font-semibold transition disabled:bg-neutral-100 disabled:text-neutral-400 ${
                        startsAt === s.startsAt ? "bg-brand text-white" : "bg-white text-ink-700 shadow-card"
                      }`}
                    >
                      {formatSlotTime(s.startsAt)}
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="mt-8">
              <label htmlFor="note" className="font-display text-lg font-extrabold">
                Catatan <span className="text-sm font-medium text-ink-400">(opsional)</span>
              </label>
              <textarea
                id="note"
                value={note}
                maxLength={300}
                onChange={(e) => setNote(e.target.value)}
                className="field mt-3 h-24 py-3"
                placeholder="Misalnya: takut suara hair dryer"
              />
            </section>

            {error && <p className="mt-6 alert-error">{error}</p>}

            <div className="mt-8 card flex flex-wrap items-center justify-between gap-4 p-5">
              <p className="text-sm text-ink-500">
                {startsAt
                  ? `${formatSlotDate(startsAt)}, jam ${formatSlotTime(startsAt)}`
                  : "Pilih jam dulu."}
              </p>
              <button
                onClick={() => void book()}
                disabled={!user || !petId || !startsAt || submitting}
                className="btn-primary"
              >
                {submitting ? "Memesan…" : "Booking sekarang"}
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
