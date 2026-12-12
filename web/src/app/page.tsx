import Link from "next/link";
import { Logo } from "@/components/Logo";
import { PetIcon } from "@/components/PetIcon";
import { ProductVisual } from "@/components/ProductVisual";
import { Sparkles, Truck } from "lucide-react";

const FEATURES = [
  {
    title: "Tailored by pet",
    body: "Mochi the cat sees different shelves than Bruno the dog.",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 5v14M5 12h14" />
      </svg>
    ),
  },
  {
    title: "Vet-curated",
    body: "Every product reviewed by licensed Indonesian vets.",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" />
      </svg>
    ),
  },
  {
    title: "Fast couriers",
    body: "JNE, SiCepat, GoSend instant — 2-day average.",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M3 7h11v8H3zM14 10h4l3 3v2h-7" />
        <circle cx="7" cy="17" r="1.5" /><circle cx="17" cy="17" r="1.5" />
      </svg>
    ),
  },
  {
    title: "Easy returns",
    body: "14-day no-questions returns. Even on opened bags.",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M9 14 4 9l5-5" /><path d="M4 9h11a5 5 0 0 1 0 10h-3" />
      </svg>
    ),
  },
];

const STEPS = [
  {
    n: "01",
    title: "Tell us about your pet",
    body: "Breed, age, weight, food preferences. Skip what you don't know — we'll ask later.",
  },
  {
    n: "02",
    title: "Get a personalised aisle",
    body: "Curated food, treats, toys & health pairings vet-approved for their profile.",
  },
  {
    n: "03",
    title: "Subscribe & save",
    body: "Auto-deliver kibble every 4–8 weeks. Pause, edit, or cancel anytime.",
  },
];

const PETS = ["cat", "dog", "rabbit", "bird", "fish"] as const;

export default function LandingPage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      {/* top nav */}
      <nav className="flex items-center gap-6 py-2">
        <Logo />
        <div className="ml-2 hidden items-center gap-5 text-sm font-medium text-ink-700 md:flex">
          <Link href="/products">Shop</Link>
          <span>Why PetCommerce</span>
          <span>Vet network</span>
          <span>Brands</span>
          <span>Help</span>
        </div>
        <div className="ml-auto flex items-center gap-3">
          <Link href="/signin" className="text-sm font-medium">
            Sign in
          </Link>
          <Link href="/signup" className="btn-dark btn-sm">
            Get started →
          </Link>
        </div>
      </nav>

      {/* hero */}
      <section className="grid items-center gap-8 py-10 md:grid-cols-2 md:py-16">
        <div className="animate-fade-up">
          <span className="chip"><Sparkles size={14} aria-hidden /> Personalised by pet, vet-curated</span>
          <h1 className="mt-5 font-display text-5xl font-extrabold leading-[1.05] tracking-tight md:text-6xl">
            The pet aisle,
            <br />
            made <span className="text-brand">just for them.</span>
          </h1>
          <p className="mt-5 max-w-md text-ink-500">
            Tell us about your pet. We&apos;ll curate food, treats, and toys
            vet-approved for their breed, age, and quirks — delivered anywhere in
            Indonesia.
          </p>

          {/* pet picker */}
          <div className="mt-7 flex items-center gap-3 rounded-md border border-cream-200 bg-white p-3">
            <span className="px-2 text-xs font-bold uppercase tracking-wide text-ink-400">
              Start
              <br />
              with
            </span>
            <div className="flex gap-2">
              {PETS.map((p, i) => (
                <button
                  key={p}
                  className={`grid h-10 w-10 place-items-center rounded-full text-lg transition ${
                    i === 0 ? "bg-brand-soft ring-2 ring-brand" : "bg-cream hover:bg-cream-200"
                  }`}
                >
                  <PetIcon type={p} size={20} />
                </button>
              ))}
            </div>
            <Link href="/signup" className="btn-primary ml-auto btn-sm">
              Continue →
            </Link>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-400">
            <span className="font-semibold uppercase tracking-wide">
              Trusted by 49,000+ pet parents
            </span>
            <span className="opacity-50">·</span>
            <span>DETIK · Kompas · Jakarta Post · Tempo</span>
          </div>
        </div>

        {/* hero visual */}
        <div className="relative animate-fade-up [animation-delay:80ms]">
          <div className="relative aspect-[5/4] overflow-hidden rounded-lg bg-brand">
            <div className="absolute right-8 top-8 h-32 w-32 rounded-full bg-white/15" />
            <div className="absolute right-6 top-6 h-20 w-20 rounded-full bg-accent-gold/80" />
            {/* floating product card */}
            <div className="absolute left-6 top-10 w-44 rotate-[-6deg] rounded-md bg-white p-3 shadow-lift">
              <ProductVisual category="food" className="aspect-square" />
              <p className="mt-2 text-sm font-bold">Salmon &amp; Tuna Pâté</p>
              <p className="text-xs text-ink-400">Rp78.000 · 1.5kg</p>
            </div>
            {/* delivery chip */}
            <div className="absolute bottom-10 right-6 flex items-center gap-2 rounded-sm bg-white px-3 py-2 shadow-lift">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-accent-mint text-mint-700"><Truck size={16} aria-hidden /></span>
              <div className="text-xs">
                <p className="font-bold">Arrives tomorrow</p>
                <p className="text-ink-400">Free over Rp250k · JNE YES</p>
              </div>
            </div>
            {/* discount pill */}
            <div className="absolute right-10 top-1/2 rounded-full bg-accent-coral px-3 py-1.5 text-xs font-bold text-white">
              10% off first order
            </div>
            {/* pets silhouette row */}
            <div className="absolute bottom-0 left-0 flex w-full justify-around pb-4 text-white opacity-90">
              <PetIcon type="cat" size={40} /><PetIcon type="dog" size={40} /><PetIcon type="rabbit" size={40} />
            </div>
          </div>
        </div>
      </section>

      {/* feature row */}
      <section className="grid gap-4 py-6 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map((f) => (
          <div key={f.title} className="rounded-md bg-white p-5 shadow-card">
            <span className="grid h-10 w-10 place-items-center rounded-sm bg-brand-soft text-brand">
              {f.icon}
            </span>
            <h3 className="mt-4 font-display font-bold">{f.title}</h3>
            <p className="mt-1 text-sm text-ink-500">{f.body}</p>
          </div>
        ))}
      </section>

      {/* how it works */}
      <section className="grid gap-8 py-14 md:grid-cols-2">
        <div>
          <p className="font-mono text-xs font-bold uppercase tracking-widest text-brand">
            How it works
          </p>
          <h2 className="mt-3 font-display text-4xl font-extrabold leading-tight">
            Set up your pet&apos;s shelf in 90 seconds.
          </h2>
          <p className="mt-4 max-w-sm text-ink-500">
            One profile per pet. We use breed, age, and dietary notes to build their
            personalised aisle — and re-tune as they grow.
          </p>
          <Link href="/signup" className="btn-dark mt-7">
            Create your account →
          </Link>
        </div>
        <div className="space-y-3">
          {STEPS.map((s, i) => (
            <div
              key={s.n}
              className={`flex items-start gap-4 rounded-md p-5 ${
                i === 0 ? "bg-brand-soft" : "bg-white shadow-card"
              }`}
            >
              <span className="font-display text-2xl font-extrabold text-brand">
                {s.n}
              </span>
              <div>
                <h3 className="font-display font-bold">{s.title}</h3>
                <p className="mt-1 text-sm text-ink-500">{s.body}</p>
              </div>
              <svg viewBox="0 0 24 24" className="ml-auto h-5 w-5 shrink-0 text-ink-400" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="m9 18 6-6-6-6" />
              </svg>
            </div>
          ))}
        </div>
      </section>

      {/* CTA banner */}
      <section className="my-6 grid items-center gap-6 rounded-lg bg-ink p-8 text-white md:grid-cols-2 md:p-12">
        <div>
          <h2 className="font-display text-3xl font-extrabold leading-tight">
            10% off your first order.
            <br />
            Sign up takes 90 seconds.
          </h2>
          <p className="mt-3 text-sm text-white/60">
            We&apos;ll email a one-time code — no password needed to start.
          </p>
        </div>
        <div className="flex flex-col gap-3">
          <Link href="/signup" className="btn-primary w-full">
            Create your account
          </Link>
          <Link
            href="/signin"
            className="w-full rounded-sm border border-white/20 px-6 py-3.5 text-center font-semibold text-white transition hover:bg-white/10"
          >
            I already have one — sign in
          </Link>
        </div>
      </section>

      {/* footer */}
      <footer className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-cream-200 py-8 text-sm text-ink-400 sm:flex-row">
        <Logo size={24} />
        <div className="flex gap-5">
          <span>About</span>
          <span>Vet network</span>
          <span>Careers</span>
          <span>Privacy</span>
          <span>Terms</span>
        </div>
        <span>© 2026 PetCommerce</span>
      </footer>
    </main>
  );
}
