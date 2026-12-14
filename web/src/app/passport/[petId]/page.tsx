"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ArrowLeft, Trash2 } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { PetIcon } from "@/components/PetIcon";
import { DueBadge } from "@/components/DueBadge";
import { api, ApiError } from "@/lib/api";
import {
  HEALTH_RECORD_LABEL,
  PET_TYPE_LABEL,
  formatDay,
  todayInJakarta,
  type HealthRecord,
  type HealthRecordKind,
  type Pet,
} from "@/lib/types";

const KINDS = Object.keys(HEALTH_RECORD_LABEL) as HealthRecordKind[];

export default function PassportPage() {
  const { petId } = useParams<{ petId: string }>();
  const [pet, setPet] = useState<Pet | null>(null);
  const [records, setRecords] = useState<HealthRecord[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [weight, setWeight] = useState("");
  const [allergies, setAllergies] = useState("");
  const [healthMsg, setHealthMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [savingHealth, setSavingHealth] = useState(false);

  const [kind, setKind] = useState<HealthRecordKind>("vaccine");
  const [name, setName] = useState("");
  const [givenOn, setGivenOn] = useState(todayInJakarta());
  const [nextDueOn, setNextDueOn] = useState("");
  const [note, setNote] = useState("");
  const [recordError, setRecordError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api.passport(petId);
      setPet(data.pet);
      setRecords(data.records);
      setLoadError(null);
      return data.pet;
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : "Pet Passport gagal dimuat.");
      return null;
    }
  }, [petId]);

  useEffect(() => {
    void load().then((p) => {
      if (!p) return;
      setWeight(p.weightKg ? String(p.weightKg) : "");
      setAllergies(p.allergies ?? "");
    });
  }, [load]);

  async function saveHealth(e: React.FormEvent) {
    e.preventDefault();
    const kg = weight.trim() === "" ? 0 : Number(weight.replace(",", "."));
    if (!Number.isFinite(kg) || kg < 0 || kg > 200) {
      setHealthMsg({ ok: false, text: "Berat harus angka antara 0 dan 200 kg." });
      return;
    }
    setSavingHealth(true);
    try {
      const { pet } = await api.updateHealth(petId, { weightKg: kg, allergies: allergies.trim() });
      setPet(pet);
      setHealthMsg({ ok: true, text: "Tersimpan." });
    } catch (err) {
      setHealthMsg({ ok: false, text: err instanceof ApiError ? err.message : "Gagal menyimpan." });
    } finally {
      setSavingHealth(false);
    }
  }

  async function addRecord(e: React.FormEvent) {
    e.preventDefault();
    setAdding(true);
    setRecordError(null);
    try {
      await api.addHealthRecord(petId, {
        kind,
        name: name.trim(),
        givenOn,
        nextDueOn: nextDueOn || undefined,
        note: note.trim() || undefined,
      });
      setName("");
      setNextDueOn("");
      setNote("");
      await load();
    } catch (err) {
      setRecordError(err instanceof ApiError ? err.message : "Catatan gagal disimpan.");
    } finally {
      setAdding(false);
    }
  }

  async function removeRecord(id: string) {
    if (!window.confirm("Hapus catatan ini?")) return;
    setDeleting(id);
    try {
      await api.deleteHealthRecord(petId, id);
      await load();
    } catch (err) {
      setRecordError(err instanceof ApiError ? err.message : "Catatan gagal dihapus.");
    } finally {
      setDeleting(null);
    }
  }

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <Link href="/passport" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-500 hover:text-ink">
          <ArrowLeft size={16} aria-hidden /> Pet Passport
        </Link>

        {loadError && <p className="mt-6 alert-error">{loadError}</p>}
        {!pet && !loadError && <div className="mt-6 h-28 animate-pulse rounded-md bg-cream" />}

        {pet && (
          <>
            <div className="mt-4 flex items-center gap-4">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-soft text-brand">
                <PetIcon type={pet.petType} size={28} />
              </span>
              <div>
                <h1 className="font-display text-4xl font-extrabold">{pet.name}</h1>
                <p className="text-ink-500">
                  {[PET_TYPE_LABEL[pet.petType], pet.breed].filter(Boolean).join(" · ")}
                </p>
              </div>
            </div>

            <form onSubmit={saveHealth} className="mt-8 card space-y-4 p-5">
              <h2 className="font-display text-xl font-extrabold">Profil kesehatan</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-semibold">
                  Berat (kg)
                  <input
                    inputMode="decimal"
                    value={weight}
                    onChange={(e) => setWeight(e.target.value)}
                    className="field mt-1"
                    placeholder="4,2"
                  />
                </label>
                <label className="block text-sm font-semibold">
                  Alergi
                  <input
                    value={allergies}
                    maxLength={300}
                    onChange={(e) => setAllergies(e.target.value)}
                    className="field mt-1"
                    placeholder="Misalnya: ayam, debu"
                  />
                </label>
              </div>
              <div className="flex items-center gap-3">
                <button type="submit" disabled={savingHealth} className="btn-primary btn-sm">
                  {savingHealth ? "Menyimpan…" : "Simpan"}
                </button>
                {healthMsg && (
                  <span className={`text-sm ${healthMsg.ok ? "text-mint-700" : "text-accent-coral"}`}>
                    {healthMsg.text}
                  </span>
                )}
              </div>
            </form>

            <section className="mt-8">
              <h2 className="font-display text-xl font-extrabold">Riwayat</h2>
              {records.length === 0 && (
                <p className="mt-3 text-ink-500">Belum ada catatan. Tambah vaksin atau obat pertama di bawah.</p>
              )}
              <ul className="mt-3 space-y-3">
                {records.map((r) => (
                  <li key={r.id} className="card flex items-start justify-between gap-3 p-5">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-brand">
                        {HEALTH_RECORD_LABEL[r.kind] ?? r.kind}
                      </p>
                      <p className="font-display text-lg font-extrabold">{r.name}</p>
                      <p className="text-sm text-ink-500">Diberikan {formatDay(r.givenOn)}</p>
                      {r.note && <p className="mt-1 text-sm text-ink-700">“{r.note}”</p>}
                      {r.nextDueOn && (
                        <div className="mt-2">
                          <DueBadge nextDueOn={r.nextDueOn} />
                        </div>
                      )}
                    </div>
                    <button
                      onClick={() => void removeRecord(r.id)}
                      disabled={deleting === r.id}
                      aria-label={`Hapus ${r.name}`}
                      className="text-ink-400 hover:text-accent-coral"
                    >
                      <Trash2 size={18} aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            <form onSubmit={addRecord} className="mt-8 card space-y-4 p-5">
              <h2 className="font-display text-xl font-extrabold">Tambah catatan</h2>
              <div className="flex flex-wrap gap-2">
                {KINDS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setKind(k)}
                    className={`chip ${kind === k ? "bg-brand text-white" : ""}`}
                  >
                    {HEALTH_RECORD_LABEL[k]}
                  </button>
                ))}
              </div>
              <label className="block text-sm font-semibold">
                Nama vaksin / obat
                <input
                  required
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="field mt-1"
                  placeholder={kind === "vaccine" ? "Misalnya: Tricat, Rabies" : "Misalnya: Revolution"}
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-semibold">
                  Tanggal diberikan
                  <input
                    type="date"
                    required
                    max={todayInJakarta()}
                    value={givenOn}
                    onChange={(e) => setGivenOn(e.target.value)}
                    className="field mt-1"
                  />
                </label>
                <label className="block text-sm font-semibold">
                  Jadwal berikutnya <span className="font-medium text-ink-400">(opsional)</span>
                  <input
                    type="date"
                    min={givenOn}
                    value={nextDueOn}
                    onChange={(e) => setNextDueOn(e.target.value)}
                    className="field mt-1"
                  />
                </label>
              </div>
              <label className="block text-sm font-semibold">
                Catatan <span className="font-medium text-ink-400">(opsional)</span>
                <input
                  maxLength={300}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="field mt-1"
                  placeholder="Misalnya: di Klinik Sehat, dr. Rina"
                />
              </label>
              {recordError && <p className="alert-error">{recordError}</p>}
              <button type="submit" disabled={adding} className="btn-primary">
                {adding ? "Menyimpan…" : "Tambah catatan"}
              </button>
            </form>
          </>
        )}
      </main>
    </div>
  );
}
