"use client";

import { Check } from "lucide-react";
import { PetIcon } from "@/components/PetIcon";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/Logo";
import { useAuth } from "@/components/AuthProvider";
import { ApiError } from "@/lib/api";

const CITIES = ["Jakarta", "Bandung", "Surabaya", "Bali", "Yogyakarta", "Other"];
const PERKS = [
  "Katalog pilihan dokter hewan, tanpa produk abal-abal",
  "Dikirim lewat JNE, SiCepat & GoSend",
  "Satu profil untuk tiap hewan, sebanyak apa pun",
  "Menyesuaikan seiring hewanmu tumbuh",
];

function passwordStrength(pw: string): { score: number; label: string } {
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  const labels = ["terlalu pendek", "lemah", "lumayan", "bagus", "kuat"];
  return { score, label: labels[score] };
}

export default function SignUpPage() {
  const router = useRouter();
  const { signUp } = useAuth();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [city, setCity] = useState("Jakarta");
  const [agree, setAgree] = useState(false);
  const [news, setNews] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { score, label } = passwordStrength(password);
  // The backend enforces min=8; mirroring it here avoids a pointless round trip.
  const canSubmit = agree && name.trim() && email.trim() && password.length >= 8;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setError(null);
    setSubmitting(true);
    try {
      await signUp({
        name: name.trim(),
        email: email.trim(),
        password,
        phone: phone.trim() || undefined,
        city,
        marketingOptIn: news,
      });
      // Step 2 of the stepper: the pet profile is the UVP, so the flow goes there
      // rather than dropping people on the catalog.
      router.replace("/pet-profile");
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setError("Email ini sudah terdaftar. Coba masuk saja.");
      } else if (err instanceof ApiError && err.isRateLimited) {
        const mins = Math.ceil((err.retryAfter ?? 3600) / 60);
        setError(`Terlalu banyak pendaftaran dari koneksi ini. Coba lagi dalam ${mins} menit.`);
      } else {
        setError(err instanceof Error ? err.message : "Akun gagal dibuat.");
      }
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen px-4 py-6">
      <div className="mx-auto flex max-w-6xl items-center justify-between">
        <Logo />
        <p className="text-sm text-ink-500">
          Sudah punya akun?{" "}
          <Link href="/signin" className="font-semibold text-brand">
            Masuk →
          </Link>
        </p>
      </div>

      <div className="mx-auto mt-6 grid max-w-6xl gap-6 md:grid-cols-2">
        {/* left: marketing card */}
        <aside className="rounded-lg bg-white p-7 shadow-card">
          <div className="relative aspect-[5/3] overflow-hidden rounded-md bg-brand">
            <div className="absolute right-8 top-6 h-20 w-20 rounded-full bg-accent-gold/80" />
            <div className="absolute bottom-0 left-0 flex w-full justify-around pb-3 text-white">
              <PetIcon type="dog" size={40} />
              <PetIcon type="cat" size={40} />
              <PetIcon type="rabbit" size={40} />
              <PetIcon type="bird" size={40} />
            </div>
          </div>
          <h2 className="mt-4 font-display text-3xl font-extrabold leading-tight">
            Siapkan rak hewanmu dalam 90 detik.
          </h2>
          <p className="mt-3 text-ink-500">
            Satu akun gratis. Tambah hewan sebanyak apa pun. Kami sesuaikan raknya
            untuk masing-masing.
          </p>
          <ul className="mt-6 space-y-3">
            {PERKS.map((perk) => (
              <li key={perk} className="flex items-center gap-3 text-sm">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-brand-soft text-brand">
                  <Check size={14} aria-hidden />
                </span>
                {perk}
              </li>
            ))}
          </ul>
        </aside>

        {/* right: form */}
        <section className="rounded-lg bg-white p-7 shadow-card">
          <ol className="flex items-center gap-2 text-sm">
            {[
              { n: 1, label: "Akunmu", active: true },
              { n: 2, label: "Ceritakan soal hewanmu" },
              { n: 3, label: "Atur rak khususmu" },
            ].map((s) => (
              <li key={s.n} className="flex flex-1 items-center gap-2">
                <span
                  className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${
                    s.active ? "bg-brand text-white" : "bg-cream text-ink-400"
                  }`}
                >
                  {s.n}
                </span>
                <span className={s.active ? "font-semibold" : "text-ink-400"}>
                  {s.label}
                </span>
              </li>
            ))}
          </ol>

          <h1 className="mt-7 font-display text-4xl font-extrabold">
            Buat akunmu
          </h1>
          <p className="mt-1 text-sm text-ink-500">
            Langkah 1 dari 3 · Hewanmu bisa ditambah setelah ini.
          </p>

          {/* Social sign-on appears in the design but has no backend yet. */}
          <div className="mt-6 grid grid-cols-3 gap-3">
            {["Google", "Apple", "Facebook"].map((provider) => (
              <button
                key={provider}
                type="button"
                disabled
                title="Daftar lewat media sosial belum tersedia"
                className="btn-ghost cursor-not-allowed gap-2 px-3 py-3 text-sm opacity-40"
              >
                {provider}
              </button>
            ))}
          </div>
          <p className="mt-2 text-center text-xs text-ink-400">
            Daftar lewat media sosial segera hadir. Untuk sekarang, pakai email dulu.
          </p>

          <div className="my-5 flex items-center gap-3 text-xs uppercase tracking-wide text-ink-400">
            <span className="h-px flex-1 bg-cream-200" /> atau pakai email{" "}
            <span className="h-px flex-1 bg-cream-200" />
          </div>

          <form onSubmit={handleSubmit} noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wide text-ink-500">
                  Nama lengkap
                </span>
                <input
                  autoComplete="name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="field mt-1.5"
                  placeholder="Nama lengkapmu"
                />
              </label>
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wide text-ink-500">
                  No. HP
                </span>
                <input
                  type="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="field mt-1.5"
                  placeholder="+62 812 …"
                />
                <span className="mt-1 block text-xs text-ink-400">
                  Untuk info dari kurir
                </span>
              </label>
            </div>

            <label className="mt-4 block">
              <span className="text-xs font-bold uppercase tracking-wide text-ink-500">
                Email
              </span>
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="field mt-1.5"
                placeholder="you@email.com"
              />
            </label>

            <label className="mt-4 block">
              <span className="text-xs font-bold uppercase tracking-wide text-ink-500">
                Kata sandi
              </span>
              <input
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                className="field mt-1.5"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 8 karakter"
              />
              <div className="mt-2 flex items-center gap-2">
                <div className="flex flex-1 gap-1">
                  {[0, 1, 2, 3].map((i) => (
                    <span
                      key={i}
                      className={`h-1.5 flex-1 rounded-full ${
                        i < score ? "bg-success" : "bg-cream-200"
                      }`}
                    />
                  ))}
                </div>
                <span className="text-xs text-ink-400">
                  Kekuatan: {label}
                  {password && ` · ${password.length} chars`}
                </span>
              </div>
            </label>

            <div className="mt-5">
              <span className="text-xs font-bold uppercase tracking-wide text-ink-500">
                Kotamu
              </span>
              <div className="mt-2 flex flex-wrap gap-2">
                {CITIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCity(c)}
                    className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                      city === c
                        ? "bg-brand text-white"
                        : "bg-cream text-ink-700 hover:bg-cream-200"
                    }`}
                  >
                    {c === "Other" ? "Lainnya" : c}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-5 space-y-3 text-sm">
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={agree}
                  onChange={(e) => setAgree(e.target.checked)}
                  className="mt-0.5 h-5 w-5 accent-brand"
                />
                <span>Saya setuju dengan Ketentuan Layanan dan Kebijakan Privasi</span>
              </label>
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={news}
                  onChange={(e) => setNews(e.target.checked)}
                  className="mt-0.5 h-5 w-5 accent-brand"
                />
                <span>
                  Kirimi saya promo, tips dokter hewan &amp; info stok baru
                  <span className="block text-xs text-ink-400">
                    Sekitar 1–2 email per bulan. Bisa berhenti kapan saja.
                  </span>
                </span>
              </label>
            </div>

            {error && (
              <p
                role="alert"
                className="mt-4 rounded-sm bg-accent-coral/15 px-4 py-3 text-sm font-medium text-accent-coral"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={!canSubmit || submitting}
              className="btn-primary mt-6 w-full disabled:opacity-60"
            >
              {submitting ? "Membuat akunmu…" : "Lanjut · Kenalan dengan hewanmu →"}
            </button>
            {!agree && (
              <p className="mt-2 text-center text-xs text-ink-400">
                Setujui ketentuan untuk lanjut.
              </p>
            )}
          </form>
        </section>
      </div>
    </main>
  );
}
