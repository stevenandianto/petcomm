"use client";

import { Heart } from "lucide-react";
import { PetIcon } from "@/components/PetIcon";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Logo } from "@/components/Logo";
import { useAuth } from "@/components/AuthProvider";
import { ApiError } from "@/lib/api";

const STATS = [
  { value: "48k", label: "pet parents" },
  { value: "4.9", label: "avg rating" },
  { value: "24/7", label: "vet chat" },
];

function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { signIn } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [keep, setKeep] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Set by middleware when it bounces an unauthenticated request, so the user lands
  // back where they were headed instead of always on /home.
  const next = searchParams.get("next") || "/home";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await signIn(email.trim(), password, keep);
      router.replace(next);
    } catch (err) {
      if (err instanceof ApiError && err.isRateLimited) {
        const mins = Math.ceil((err.retryAfter ?? 900) / 60);
        setError(`Too many attempts. Try again in about ${mins} minute${mins === 1 ? "" : "s"}.`);
      } else if (err instanceof ApiError && err.isUnauthorized) {
        // Deliberately does not say which half was wrong — that would confirm
        // whether an email is registered.
        setError("That email and password don't match.");
      } else {
        setError(err instanceof Error ? err.message : "Could not sign in.");
      }
      setSubmitting(false);
    }
  }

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
        {/* left: brand panel */}
        <aside className="relative flex flex-col justify-between overflow-hidden rounded-lg bg-brand p-8 text-white">
          <div className="absolute right-0 top-8 h-56 w-56 translate-x-1/4 rounded-full bg-white/15" />
          <div className="absolute right-6 top-12 h-28 w-28 rounded-full bg-accent-gold/70" />
          <div className="relative z-10">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wide">
              <Heart size={14} aria-hidden /> Welcome back
            </span>
            <h2 className="mt-5 font-display text-5xl font-extrabold leading-[1.02]">
              Welcome back to the aisle.
            </h2>
            <p className="mt-4 max-w-sm text-white/80">
              Pick up where you left off — your pet&apos;s shelf is right where you
              left it.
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
          <PetIcon type="cat" size={72} className="absolute bottom-2 right-6 opacity-90" />
        </aside>

        {/* right: form */}
        <section className="rounded-lg bg-white p-8 shadow-card">
          <h1 className="font-display text-4xl font-extrabold">Sign in</h1>
          <p className="mt-1 text-ink-500">Use the email tied to your pet profile.</p>

          {/* Social sign-on is in the design but has no backend yet (PRD FR-1.1 names
              Google only). Shown disabled rather than as buttons that do nothing. */}
          <div className="mt-6 grid grid-cols-3 gap-3">
            {["Google", "Apple", "Facebook"].map((provider) => (
              <button
                key={provider}
                type="button"
                disabled
                title="Social sign-in is not available yet"
                className="btn-ghost cursor-not-allowed gap-2 px-3 py-3 text-sm opacity-40"
              >
                {provider}
              </button>
            ))}
          </div>
          <p className="mt-2 text-center text-xs text-ink-400">
            Social sign-in coming soon — use your email for now.
          </p>

          <div className="my-5 flex items-center gap-3 text-xs uppercase tracking-wide text-ink-400">
            <span className="h-px flex-1 bg-cream-200" /> or with email{" "}
            <span className="h-px flex-1 bg-cream-200" />
          </div>

          <form onSubmit={handleSubmit} noValidate>
            <label className="block">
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
                Password
              </span>
              <div className="relative mt-1.5">
                <input
                  type={show ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="field pr-16"
                  placeholder="Your password"
                />
                <button
                  type="button"
                  onClick={() => setShow((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-brand"
                >
                  {show ? "Hide" : "Show"}
                </button>
              </div>
            </label>

            <div className="mt-4 flex items-center justify-between">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={keep}
                  onChange={(e) => setKeep(e.target.checked)}
                  className="h-5 w-5 accent-brand"
                />
                Keep me signed in
              </label>
              <span
                className="cursor-not-allowed text-sm font-semibold text-ink-400"
                title="Password reset is not available yet"
              >
                Forgot password?
              </span>
            </div>

            {error && (
              <p
                role="alert"
                className="mt-4 rounded-sm bg-accent-coral/15 px-4 py-3 text-sm font-medium text-accent-coral"
              >
                {error}
              </p>
            )}

            <button type="submit" disabled={submitting} className="btn-primary mt-5 w-full disabled:opacity-60">
              {submitting ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <p className="mt-4 text-center text-xs text-ink-400">
            By signing in you agree to our <u>Terms</u> and <u>Privacy Policy</u>.
          </p>
        </section>
      </div>
    </main>
  );
}

export default function SignInPage() {
  // useSearchParams (for the ?next= redirect target) needs a Suspense boundary or
  // this page cannot be prerendered.
  return (
    <Suspense fallback={<main className="min-h-screen px-4 py-6" />}>
      <SignInForm />
    </Suspense>
  );
}
