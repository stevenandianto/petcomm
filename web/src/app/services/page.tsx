"use client";

import Link from "next/link";
import { Clock, Scissors } from "lucide-react";
import { useEffect, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { api } from "@/lib/api";
import {
  formatIDR,
  PET_TYPE_LABEL,
  SERVICE_KIND_LABEL,
  type Service,
  type ServiceKind,
} from "@/lib/types";

/** PRD Menu 2: grooming, daycare and clinic services you can book a slot for. */
export default function ServicesPage() {
  const [services, setServices] = useState<Service[]>([]);
  const [kind, setKind] = useState<ServiceKind | "all">("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .listServices()
      .then(({ services }) => setServices(services))
      .catch(() => setError("Layanan gagal dimuat."))
      .finally(() => setLoading(false));
  }, []);

  const visible = kind === "all" ? services : services.filter((s) => s.kind === kind);

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="font-display text-4xl font-extrabold">Layanan</h1>
        <p className="mt-2 text-ink-500">
          Pilih layanan dan jamnya. Bayar online setelah booking, atau di tempat waktu kamu datang.
        </p>

        <div className="mt-5 flex flex-wrap gap-2">
          {(["all", "grooming", "daycare", "vet"] as const).map((key) => (
            <button
              key={key}
              onClick={() => setKind(key)}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                kind === key ? "bg-ink text-white" : "bg-white text-ink-700 shadow-card"
              }`}
            >
              {key === "all" ? "Semua" : SERVICE_KIND_LABEL[key]}
            </button>
          ))}
        </div>

        {loading && <div className="mt-6 h-28 animate-pulse rounded-md bg-cream" />}
        {error && <p className="mt-6 alert-error">{error}</p>}
        {!loading && !error && visible.length === 0 && (
          <p className="mt-6 text-ink-500">Belum ada layanan di kategori ini.</p>
        )}

        <ul className="mt-6 space-y-3">
          {visible.map((s) => (
            <li key={s.id}>
              <Link
                href={`/services/${s.id}`}
                className="block card p-5 transition hover:shadow-lift"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="chip">
                      <Scissors size={14} aria-hidden /> {SERVICE_KIND_LABEL[s.kind]}
                      {s.petCategory && ` · ${PET_TYPE_LABEL[s.petCategory]}`}
                    </span>
                    <p className="mt-2 font-display text-lg font-extrabold">{s.name}</p>
                    <p className="mt-1 text-sm text-ink-500">{s.description}</p>
                  </div>
                  <p className="font-display text-lg font-extrabold">{formatIDR(s.price)}</p>
                </div>
                <div className="mt-3 flex items-center justify-between text-sm">
                  <span className="flex items-center gap-1.5 text-ink-500">
                    <Clock size={16} aria-hidden /> Sekitar {s.durationMinutes} menit
                  </span>
                  <span className="font-semibold text-brand">Pilih jadwal →</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
