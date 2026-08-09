"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Logo } from "./Logo";
import { useAuth } from "./AuthProvider";
import { useCart } from "./CartProvider";

/** Each nav label maps to the filter it actually applies, so they stop all
 *  pointing at the same unfiltered /products. */
const NAV: { label: string; href: string }[] = [
  { label: "Shop", href: "/products" },
  { label: "Cat", href: "/products?pet=cat" },
  { label: "Dog", href: "/products?pet=dog" },
  { label: "Small pets", href: "/products?pet=rabbit" },
];

export function SiteHeader() {
  const router = useRouter();
  const { user, status, signOut } = useAuth();
  const { count, ready: cartReady } = useCart();
  const [query, setQuery] = useState("");

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    router.push(`/products?q=${encodeURIComponent(q)}`);
  }

  return (
    <header className="sticky top-0 z-40">
      {/* Promo bar (slides 25/26). The design's "Free shipping over Rp250.000" and
          "10% off first order" are removed until those rules exist: shipping is
          always charged today, and there is no discount engine. An unbacked price
          promise in the header is worse than a shorter header. */}
      <div className="bg-ink text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-6 gap-y-1 px-4 py-2 text-xs">
          <span>🚚 JNE, SiCepat &amp; GoSend instant</span>
          <span className="opacity-40">·</span>
          <span>Vet-curated catalog</span>
        </div>
      </div>

      <div className="bg-cream/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
          <Link href="/">
            <Logo />
          </Link>
          <nav className="ml-2 hidden items-center gap-1 md:flex">
            {NAV.map((item, i) => (
              <Link
                key={item.label}
                href={item.href}
                className={`rounded-full px-3 py-1.5 text-sm font-medium transition hover:bg-white ${
                  i === 0 ? "bg-white text-ink" : "text-ink-700"
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <form
            onSubmit={handleSearch}
            className="ml-auto hidden max-w-sm flex-1 items-center gap-2 rounded-full border border-cream-200 bg-white px-4 py-2 lg:flex"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4 shrink-0 text-ink-400"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3-3" />
            </svg>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full bg-transparent text-sm outline-none placeholder:text-ink-400"
              placeholder='Search "salmon kibble", "feather wand"…'
              aria-label="Search products"
            />
          </form>

          <div className="ml-auto flex items-center gap-3 lg:ml-0">
            {/* Render nothing while the session is still unknown: showing "Sign in"
                first and swapping to a name is a visible flicker on every load. */}
            {status === "loading" ? (
              <span className="h-5 w-24 animate-pulse rounded bg-cream-200" />
            ) : user ? (
              <>
                {user.role === "admin" && (
                  <Link
                    href="/admin/orders"
                    className="rounded-full bg-ink px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white"
                  >
                    Admin
                  </Link>
                )}
                <Link
                  href="/orders"
                  className="hidden text-sm font-medium text-ink-700 hover:text-ink sm:block"
                >
                  Orders
                </Link>
                <Link
                  href="/pet-profile"
                  className="text-sm font-medium text-ink-700 hover:text-ink"
                >
                  Hi {user.name.split(" ")[0]}
                </Link>
                <button
                  onClick={() => void signOut()}
                  className="text-sm font-medium text-ink-400 hover:text-ink"
                >
                  Sign out
                </button>
              </>
            ) : (
              <Link
                href="/signin"
                className="text-sm font-medium text-ink-700 hover:text-ink"
              >
                Sign in
              </Link>
            )}
            <Link
              href="/cart"
              className="flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="9" cy="20" r="1" />
                <circle cx="18" cy="20" r="1" />
                <path d="M2 3h3l2.4 12.4a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.6L22 7H6" />
              </svg>
              Cart
              {/* Rendered only once localStorage has been read, so the server and
                  client markup agree. */}
              {cartReady && count > 0 && (
                <span className="grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-xs font-bold">
                  {count}
                </span>
              )}
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
}
