"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronRight, IdCard } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { PetIcon } from "@/components/PetIcon";
import { DueBadge } from "@/components/DueBadge";
import { useAuth } from "@/components/AuthProvider";
import { api } from "@/lib/api";
import { PET_TYPE_LABEL, type HealthRecord, type Pet } from "@/lib/types";

/** The soonest planned next dose across a pet's records, if any. */
function nextDue(records: HealthRecord[]): HealthRecord | undefined {
  return records
    .filter((r) => r.nextDueOn)
    .sort((a, b) => a.nextDueOn.localeCompare(b.nextDueOn))[0];
}

export default function PassportListPage() {
  const { status } = useAuth();
  const [pets, setPets] = useState<{ pet: Pet; records: HealthRecord[] }[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status !== "authenticated") return;
    (async () => {
      try {
        const { pets } = await api.listPets();
        setPets(await Promise.all(pets.map((p) => api.passport(p.id))));
      } catch {
        setError("Pet Passport gagal dimuat.");
      }
    })();
  }, [status]);

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="font-display text-4xl font-extrabold">Pet Passport</h1>
        <p className="mt-2 text-ink-500">
          Buku vaksin digital: catat vaksin, obat kutu, dan obat cacing tiap hewan, plus jadwal
          berikutnya.
        </p>

        {error && <p className="mt-6 alert-error">{error}</p>}
        {!pets && !error && <div className="mt-6 h-28 animate-pulse rounded-md bg-cream" />}

        {pets?.length === 0 && (
          <div className="mt-8 card rounded-lg p-10 text-center">
            <IdCard size={48} aria-hidden className="mx-auto text-brand" />
            <p className="mt-4 font-display text-2xl font-extrabold">Belum ada hewan.</p>
            <Link href="/pet-profile" className="btn-primary mt-6 inline-flex">
              Tambah hewan
            </Link>
          </div>
        )}

        <ul className="mt-6 space-y-3">
          {pets?.map(({ pet, records }) => {
            const due = nextDue(records);
            return (
              <li key={pet.id}>
                <Link
                  href={`/passport/${pet.id}`}
                  className="card flex items-center gap-4 p-5 transition hover:ring-2 hover:ring-brand"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-brand">
                    <PetIcon type={pet.petType} size={24} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-lg font-extrabold">{pet.name}</p>
                    <p className="text-sm text-ink-500">
                      {PET_TYPE_LABEL[pet.petType]} · {records.length} catatan
                    </p>
                    {due && (
                      <div className="mt-2">
                        <DueBadge nextDueOn={due.nextDueOn} />
                      </div>
                    )}
                  </div>
                  <ChevronRight aria-hidden className="text-ink-400" />
                </Link>
              </li>
            );
          })}
        </ul>
      </main>
    </div>
  );
}
