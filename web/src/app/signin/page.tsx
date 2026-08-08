"use client";

import Link from "next/link";
import { useState } from "react";
import { Logo } from "@/components/Logo";

const STATS = [
  { value: "48k", label: "pet parents" },
  { value: "4.9★", label: "avg rating" },
  { value: "24/7", label: "vet chat" },
];

export default function SignInPage() {
  const [show, setShow] = useState(false);
  const [keep, setKeep] = useState(true);

  return (
    <main className="min-h-screen px-4 py-6">
      <div className="mx-auto flex max-w-6xl items-center justify-between">
        <Logo />
        <p className="text-sm text-ink-500">
          New here?{" "}
          <Link href="/signup" className="font-semibold text-brand">
            Create an account →
          </Link>
        </p>
      </div>

      <div className="mx-auto mt-6 grid max-w-6xl gap-6 md:grid-cols-2">
        {/* left: dark welcome panel */}
        <aside className="relative flex flex-col justify-between overflow-hidden rounded-3xl bg-brand p-8 text-white">
          <div className="absolute right-0 top-8 h-56 w-56 translate-x-1/4 rounded-full bg-white/15" />
          <div className="absolute right-6 top-12 h-28 w-28 rounded-full bg-accent-gold/70" />
          <div className="relative z-10">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wide">
              ♡ Mochi missed you
            </span>
            <h2 className="mt-5 font-display text-5xl font-extrabold leading-[1.02]">
              Welcome back to the aisle.
            </h2>
            <p className="mt-4 max-w-sm text-white/80">
              Pick up where you left off — your saved cart, subscriptions, and
              Mochi&apos;s shelf are right where you left them.
            </p>
          </div>
          <div className="relative mt-10 flex gap-8">
            {STATS.map((s) => (
              <div key={s.label}>
                <p className="font-display text-3xl font-extrabold">{s.value}</p>
                <p className="text-sm text-white/70">{s.label}</p>
              </div>
            ))}
          </div>
          <span className="absolute bottom-2 right-6 text-7xl opacity-90">🐈</span>
        </aside>

        {/* right: form */}
        <section className="rounded-3xl bg-white p-8 shadow-card">
          <h1 className="font-display text-4xl font-extrabold">Sign in</h1>
          <p className="mt-1 text-ink-500">Use the email tied to your pet profile.</p>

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

          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wide text-ink-500">Email</span>
            <div className="relative mt-1.5">
              <input type="email" autoComplete="email" className="field" placeholder="you@email.com" />
            </div>
          </label>

          <label className="mt-4 block">
            <span className="text-xs font-bold uppercase tracking-wide text-ink-500">Password</span>
            <div className="relative mt-1.5">
              <input
                type={show ? "text" : "password"}
                autoComplete="current-password"
                className="field pr-16"
                placeholder="Your password"
              />
              <button
                onClick={() => setShow((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-brand"
              >
                {show ? "Hide" : "Show"}
              </button>
            </div>
          </label>

          <div className="mt-4 flex items-center justify-between">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} className="h-5 w-5 accent-brand" />
              Keep me signed in
            </label>
            <Link href="#" className="text-sm font-semibold text-brand">
              Forgot password?
            </Link>
          </div>

          <Link href="/home" className="btn-primary mt-5 w-full">
            Sign in
          </Link>

          <div className="mt-5 flex items-center gap-3 rounded-xl bg-accent-gold/30 px-4 py-3 text-sm">
            <span>⚡</span>
            <span>
              <strong>Passwordless login:</strong> we can email a one-time code instead.
            </span>
            <Link href="#" className="ml-auto whitespace-nowrap font-semibold text-brand">
              Try it →
            </Link>
          </div>

          <p className="mt-4 text-center text-xs text-ink-400">
            By signing in you agree to our <u>Terms</u> and <u>Privacy Policy</u>.
          </p>
        </section>
      </div>
    </main>
  );
}
