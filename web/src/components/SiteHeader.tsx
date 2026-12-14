"use client";

import Link from "next/link";
import { Search, ShoppingCart, Truck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Logo } from "./Logo";
import { useAuth } from "./AuthProvider";
import { useCart } from "./CartProvider";

/** Each nav label maps to the filter it actually applies, so they stop all
 *  pointing at the same unfiltered /products. */
const NAV: { label: string; href: string }[] = [
  { label: "Belanja", href: "/products" },
  { label: "Kucing", href: "/products?pet=cat" },
  { label: "Anjing", href: "/products?pet=dog" },
  { label: "Hewan kecil", href: "/products?pet=rabbit" },
  { label: "Layanan", href: "/services" },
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
          <span className="flex items-center gap-1.5">
            <Truck size={16} aria-hidden /> JNE, SiCepat &amp; GoSend Instan
          </span>
          <span className="opacity-40">·</span>
          <span>Bayar aman lewat Midtrans</span>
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
            className="ml-auto hidden h-11 max-w-sm flex-1 items-center gap-2 rounded-full bg-brand-50 px-4 lg:flex"
          >
            <Search size={20} className="shrink-0 text-ink-500" aria-hidden />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full bg-transparent text-sm outline-none placeholder:text-neutral-400"
              placeholder='Cari "kibble salmon", "stik bulu"…'
              aria-label="Cari produk"
            />
          </form>

          <div className="ml-auto flex items-center gap-3 lg:ml-0">
            {/* Render nothing while the session is still unknown: showing "Sign in"
                first and swapping to a name is a visible flicker on every load. */}
            {status === "loading" ? (
              <span className="h-5 w-24 animate-pulse rounded bg-cream-200" />
            ) : user ? (
              <>
                {(user.role === "admin" || user.role === "partner") && (
                  <Link
                    href="/admin"
                    className="rounded-full bg-ink px-2.5 py-1 text-micro text-white"
                  >
                    Dashboard mitra
                  </Link>
                )}
                <Link
                  href="/orders"
                  className="hidden text-sm font-medium text-ink-700 hover:text-ink sm:block"
                >
                  Pesanan
                </Link>
                <Link
                  href="/bookings"
                  className="hidden text-sm font-medium text-ink-700 hover:text-ink sm:block"
                >
                  Booking
                </Link>
                <Link
                  href="/passport"
                  className="hidden text-sm font-medium text-ink-700 hover:text-ink sm:block"
                >
                  Pet Passport
                </Link>
                <Link
                  href="/pet-profile"
                  className="text-sm font-medium text-ink-700 hover:text-ink"
                >
                  Hai, {user.name.split(" ")[0]}
                </Link>
                <button
                  onClick={() => void signOut()}
                  className="text-sm font-medium text-ink-400 hover:text-ink"
                >
                  Keluar
                </button>
              </>
            ) : (
              <Link
                href="/signin"
                className="text-sm font-medium text-ink-700 hover:text-ink"
              >
                Masuk
              </Link>
            )}
            <Link
              href="/cart"
              className="flex h-11 items-center gap-2 rounded-full bg-brand px-4 text-body-md font-semibold text-white hover:bg-brand-600"
            >
              <ShoppingCart size={20} aria-hidden />
              Keranjang
              {/* Rendered only once localStorage has been read, so the server and
                  client markup agree. */}
              {cartReady && count > 0 && (
                <span className="grid h-5 min-w-5 place-items-center rounded-full bg-error px-1 text-micro text-white">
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
