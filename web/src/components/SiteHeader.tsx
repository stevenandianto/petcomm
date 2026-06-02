import Link from "next/link";
import { Logo } from "./Logo";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40">
      {/* promo bar (slides 25/26) */}
      <div className="bg-ink text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-6 gap-y-1 px-4 py-2 text-xs">
          <span>🚚 Free shipping over Rp250.000</span>
          <span className="opacity-40">·</span>
          <span>New: cat dental treats</span>
          <span className="opacity-40">·</span>
          <span>
            App: <strong>10%</strong> off first order
          </span>
        </div>
      </div>
      {/* main nav */}
      <div className="bg-cream/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
          <Link href="/">
            <Logo />
          </Link>
          <nav className="ml-2 hidden items-center gap-1 md:flex">
            {["Shop", "Cat", "Dog", "Small pets", "Brands", "Deals"].map((item, i) => (
              <Link
                key={item}
                href="/products"
                className={`rounded-full px-3 py-1.5 text-sm font-medium transition hover:bg-white ${
                  i === 0 ? "bg-white text-ink" : "text-ink-700"
                }`}
              >
                {item}
              </Link>
            ))}
          </nav>
          <div className="ml-auto hidden flex-1 max-w-sm items-center gap-2 rounded-full border border-cream-200 bg-white px-4 py-2 lg:flex">
            <svg viewBox="0 0 24 24" className="h-4 w-4 text-ink-400" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3-3" />
            </svg>
            <input
              className="w-full bg-transparent text-sm outline-none placeholder:text-ink-400"
              placeholder='Search "salmon kibble", "feather wand"…'
            />
          </div>
          <div className="ml-auto flex items-center gap-3 lg:ml-0">
            <Link href="/signin" className="text-sm font-medium text-ink-700 hover:text-ink">
              Hi Andini
            </Link>
            <Link
              href="/cart"
              className="flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="9" cy="20" r="1" />
                <circle cx="18" cy="20" r="1" />
                <path d="M2 3h3l2.4 12.4a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.6L22 7H6" />
              </svg>
              Cart · 3
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
}
