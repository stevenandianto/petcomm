"use client";

import Link from "next/link";
import { useState } from "react";
import { Logo } from "@/components/Logo";

const CITIES = ["Jakarta", "Bandung", "Surabaya", "Bali", "Yogyakarta", "Other"];
const PERKS = [
  "Vet-curated catalog — no junk",
  "Free shipping over Rp 250.000",
  "Pause or cancel subscriptions anytime",
  "Re-tunes as your pet grows",
];

function passwordStrength(pw: string): { score: number; label: string } {
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  const labels = ["too short", "weak", "okay", "good", "strong"];
  return { score, label: labels[score] };
}

export default function SignUpPage() {
  const [city, setCity] = useState("Jakarta");
  const [password, setPassword] = useState("");
  const [agree, setAgree] = useState(true);
  const [news, setNews] = useState(false);
  const { score, label } = passwordStrength(password);

  return (
    <main className="min-h-screen px-4 py-6">
      <div className="mx-auto flex max-w-6xl items-center justify-between">
        <Logo />
        <p className="text-sm text-ink-500">
          Already have an account?{" "}
          <Link href="/signin" className="font-semibold text-brand">
            Sign in →
          </Link>
        </p>
      </div>

      <div className="mx-auto mt-6 grid max-w-6xl gap-6 md:grid-cols-2">
        {/* left: marketing card */}
        <aside className="rounded-3xl bg-white p-7 shadow-card">
          <div className="relative aspect-[5/3] overflow-hidden rounded-2xl bg-brand">
            <div className="absolute right-8 top-6 h-20 w-20 rounded-full bg-accent-gold/80" />
            <div className="absolute bottom-0 left-0 flex w-full justify-around pb-3 text-4xl">
              <span>🐕</span><span>🐈</span><span>🐇</span><span>🦜</span>
            </div>
          </div>
          <span className="chip mt-6">★ 10% off your first order</span>
          <h2 className="mt-4 font-display text-3xl font-extrabold leading-tight">
            Build Mochi&apos;s shelf in 90 seconds.
          </h2>
          <p className="mt-3 text-ink-500">
            One free account. Add as many pets as you like. We&apos;ll tune the aisle
            to each one.
          </p>
          <ul className="mt-6 space-y-3">
            {PERKS.map((perk) => (
              <li key={perk} className="flex items-center gap-3 text-sm">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-brand-soft text-brand">✓</span>
                {perk}
              </li>
            ))}
          </ul>
        </aside>

        {/* right: form */}
        <section className="rounded-3xl bg-white p-7 shadow-card">
          {/* stepper */}
          <ol className="flex items-center gap-2 text-sm">
            {[
              { n: 1, label: "Your account", active: true },
              { n: 2, label: "Tell us about your pet" },
              { n: 3, label: "Personalise your aisle" },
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

          <h1 className="mt-7 font-display text-4xl font-extrabold">Create your account</h1>
          <p className="mt-1 text-sm text-ink-500">
            Step 1 of 3 · We&apos;ll meet your pet on the next screen.
          </p>

          {/* social */}
          <div className="mt-6 grid grid-cols-3 gap-3">
            <button className="btn-ghost gap-2 px-3 py-3 text-sm">
              <span className="text-base">G</span> Google
            </button>
            <button className="btn-dark gap-2 px-3 py-3 text-sm"> Apple</button>
            <button className="gap-2 rounded-xl bg-[#1877F2] px-3 py-3 text-sm font-semibold text-white">
              f Facebook
            </button>
          </div>

          <div className="my-5 flex items-center gap-3 text-xs uppercase tracking-wide text-ink-400">
            <span className="h-px flex-1 bg-cream-200" /> or with email{" "}
            <span className="h-px flex-1 bg-cream-200" />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide text-ink-500">Full name</span>
              <input className="field mt-1.5" defaultValue="Andini Pertiwi" />
            </label>
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide text-ink-500">Phone</span>
              <input className="field mt-1.5" placeholder="+62 812 …" />
              <span className="mt-1 block text-xs text-ink-400">For courier updates</span>
            </label>
          </div>

          <label className="mt-4 block">
            <span className="text-xs font-bold uppercase tracking-wide text-ink-500">Email</span>
            <div className="relative mt-1.5">
              <input className="field pr-10" defaultValue="andini.p@gmail.com" />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-emerald-500">✓</span>
            </div>
          </label>

          <label className="mt-4 block">
            <span className="text-xs font-bold uppercase tracking-wide text-ink-500">Password</span>
            <input
              type="password"
              className="field mt-1.5"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
            />
            {/* strength meter */}
            <div className="mt-2 flex items-center gap-2">
              <div className="flex flex-1 gap-1">
                {[0, 1, 2, 3].map((i) => (
                  <span
                    key={i}
                    className={`h-1.5 flex-1 rounded-full ${
                      i < score ? "bg-emerald-500" : "bg-cream-200"
                    }`}
                  />
                ))}
              </div>
              <span className="text-xs text-ink-400">
                Strength: {label}
                {password && ` · ${password.length} chars`}
              </span>
            </div>
          </label>

          {/* city */}
          <div className="mt-5">
            <span className="text-xs font-bold uppercase tracking-wide text-ink-500">Your city</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {CITIES.map((c) => (
                <button
                  key={c}
                  onClick={() => setCity(c)}
                  className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                    city === c ? "bg-brand text-white" : "bg-cream text-ink-700 hover:bg-cream-200"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          {/* consent */}
          <div className="mt-5 space-y-3 text-sm">
            <label className="flex items-start gap-3">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-5 w-5 accent-brand" />
              <span>I agree to the Terms of Service and Privacy Policy</span>
            </label>
            <label className="flex items-start gap-3">
              <input type="checkbox" checked={news} onChange={(e) => setNews(e.target.checked)} className="mt-0.5 h-5 w-5 accent-brand" />
              <span>
                Send me deals, vet tips &amp; restock alerts
                <span className="block text-xs text-ink-400">
                  About 1-2 emails per month. Unsubscribe anytime.
                </span>
              </span>
            </label>
          </div>

          <Link href="/pet-profile" className="btn-primary mt-6 w-full">
            Continue · Meet your pet →
          </Link>
        </section>
      </div>
    </main>
  );
}
