"use client";

import { Check, ShoppingCart, Store, Truck } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { useAuth } from "@/components/AuthProvider";
import { useCart } from "@/components/CartProvider";
import { api, ApiError, type AddressInput, type CheckoutInput } from "@/lib/api";
import { canPickupAt, forgetPickup, rememberedPickup } from "@/lib/pickup";
import { enrichProduct } from "@/lib/product-helpers";
import {
  formatIDR,
  formatSlotDate,
  formatSlotTime,
  shopLabel,
  type Address,
  type Booking,
  type Product,
  type ShippingQuote,
} from "@/lib/types";

interface Line {
  product: Product;
  quantity: number;
}

const EMPTY_FORM: AddressInput = {
  label: "Rumah",
  recipientName: "",
  phone: "",
  addressLine: "",
  city: "",
  postalCode: "",
};

export default function CheckoutPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { lines: cartLines, ready: cartReady, clear } = useCart();

  const [lines, setLines] = useState<Line[]>([]);
  const [loadingCart, setLoadingCart] = useState(true);

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<AddressInput>(EMPTY_FORM);
  const [cities, setCities] = useState<string[]>([]);
  const [savingAddress, setSavingAddress] = useState(false);

  const [quotes, setQuotes] = useState<ShippingQuote[]>([]);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [loadingQuotes, setLoadingQuotes] = useState(false);
  const [courier, setCourier] = useState<string | null>(null);

  // "Ambil Sekalian Grooming": collect the order at one of the buyer's visits.
  // pickupId null means ship to an address.
  const [visits, setVisits] = useState<Booking[]>([]);
  const [pickupId, setPickupId] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);

  const selectedAddress =
    addresses.find((a) => a.id === selectedAddressId) ?? null;

  // Resolve the cart against current prices and stock, exactly as /cart does — the
  // totals shown here must be the ones the server will charge.
  useEffect(() => {
    if (!cartReady) return;
    if (cartLines.length === 0) {
      setLines([]);
      setLoadingCart(false);
      return;
    }
    let cancelled = false;
    Promise.all(
      cartLines.map(async (l) => {
        try {
          const { product } = await api.getProduct(l.productId);
          return { product: enrichProduct(product), quantity: Math.min(l.quantity, product.stock) };
        } catch {
          return null;
        }
      })
    ).then((results) => {
      if (cancelled) return;
      setLines(results.filter((r): r is Line => r !== null && r.quantity > 0));
      setLoadingCart(false);
    });
    return () => {
      cancelled = true;
    };
  }, [cartLines, cartReady]);

  useEffect(() => {
    api
      .listAddresses()
      .then(({ addresses }) => {
        setAddresses(addresses);
        const preferred = addresses.find((a) => a.isDefault) ?? addresses[0];
        if (preferred) setSelectedAddressId(preferred.id);
        else setShowForm(true);
      })
      .catch(() => setShowForm(true));
    api
      .shippingCities()
      .then(({ cities }) => setCities(cities))
      .catch(() => setCities([]));
    api
      .listBookings()
      .then(({ bookings }) => {
        const open = bookings
          .filter((b) => canPickupAt(b))
          .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
        setVisits(open);
        // Coming from "Belanja, ambil saat datang" on a booking: start on that visit.
        const remembered = rememberedPickup();
        if (remembered && open.some((b) => b.id === remembered)) setPickupId(remembered);
      })
      .catch(() => setVisits([]));
  }, []);

  // Prefill a first address from what sign-up already collected, rather than making
  // the user type it twice.
  useEffect(() => {
    if (!user) return;
    setForm((f) =>
      f.recipientName || f.phone || f.city
        ? f
        : {
            ...f,
            recipientName: user.name ?? "",
            phone: user.phone ?? "",
            city: user.city && user.city !== "Other" ? user.city.toLowerCase() : "",
          }
    );
  }, [user]);

  const productsTotal = useMemo(
    () => lines.reduce((sum, l) => sum + l.product.price * l.quantity, 0),
    [lines]
  );
  const totalWeight = useMemo(
    () => lines.reduce((sum, l) => sum + l.product.weightGrams * l.quantity, 0),
    [lines]
  );

  // Quotes depend on destination and weight, so they are re-fetched whenever either
  // changes. The selected courier is cleared when the options change underneath it.
  const loadQuotes = useCallback(
    async (city: string) => {
      if (!city || totalWeight <= 0) {
        setQuotes([]);
        return;
      }
      setLoadingQuotes(true);
      setQuoteError(null);
      try {
        const res = await api.shippingQuotes(city, totalWeight);
        setQuotes(res.quotes);
        setQuoteError(res.error ?? null);
        setCourier((current) =>
          res.quotes.some((q) => q.courier === current)
            ? current
            : (res.quotes[0]?.courier ?? null)
        );
      } catch {
        setQuotes([]);
        setQuoteError("Ongkir belum bisa dihitung sekarang.");
      } finally {
        setLoadingQuotes(false);
      }
    },
    [totalWeight]
  );

  useEffect(() => {
    if (selectedAddress) void loadQuotes(selectedAddress.city);
  }, [selectedAddress, loadQuotes]);

  const shippingCost = pickupId
    ? 0
    : (quotes.find((q) => q.courier === courier)?.cost ?? 0);
  const total = productsTotal + shippingCost;

  async function handleSaveAddress(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSavingAddress(true);
    try {
      const { address } = await api.createAddress({
        ...form,
        isDefault: addresses.length === 0,
      });
      setAddresses((prev) => [...prev, address]);
      setSelectedAddressId(address.id);
      setShowForm(false);
      setForm(EMPTY_FORM);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Alamat gagal disimpan."
      );
    } finally {
      setSavingAddress(false);
    }
  }

  async function handlePlaceOrder() {
    if (lines.length === 0) return;
    const items = lines.map((l) => ({ productId: l.product.id, quantity: l.quantity }));
    let input: CheckoutInput;
    if (pickupId) {
      input = { items, pickupBookingId: pickupId };
    } else if (selectedAddress && courier) {
      input = {
        items,
        courier,
        address: {
          recipientName: selectedAddress.recipientName,
          phone: selectedAddress.phone,
          addressLine: selectedAddress.addressLine,
          city: selectedAddress.city,
          postalCode: selectedAddress.postalCode,
        },
      };
    } else {
      return;
    }
    setError(null);
    setPlacing(true);
    try {
      const { order } = await api.checkout(input);
      // Only clear once the order exists — clearing first would lose the cart if the
      // request failed.
      clear();
      forgetPickup();
      router.replace(`/orders/${order.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setError(
          "Ada produk yang keburu habis dibeli orang lain saat kamu checkout. Cek lagi keranjangmu, ya."
        );
      } else if (err instanceof ApiError && err.status === 400 && pickupId) {
        setError(
          "Jadwal ini sudah tidak bisa dipakai untuk ambil pesanan. Pilih jadwal lain atau kirim ke alamat."
        );
      } else if (err instanceof ApiError && err.status === 502) {
        setError("Ongkir ke alamat ini belum bisa dihitung. Coba kurir atau alamat lain.");
      } else {
        setError(err instanceof Error ? err.message : "Pesanan gagal dibuat.");
      }
      setPlacing(false);
    }
  }

  const canPlace =
    lines.length > 0 &&
    !placing &&
    (pickupId ? true : !!selectedAddress && !!courier && !loadingQuotes);

  if (cartReady && !loadingCart && lines.length === 0) {
    return (
      <div className="min-h-screen">
        <SiteHeader />
        <main className="mx-auto max-w-3xl px-4 py-16 text-center">
          <ShoppingCart size={48} aria-hidden className="mx-auto text-brand" />
          <h1 className="mt-4 font-display text-3xl font-extrabold">
            Belum ada yang bisa di-checkout.
          </h1>
          <p className="mt-2 text-ink-500">Keranjangmu masih kosong.</p>
          <Link href="/products" className="btn-primary mt-6 inline-flex">
            Lihat katalog
          </Link>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-4 py-8">
        {/* stepper (slide 36) */}
        <ol className="flex items-center gap-3 text-sm">
          <li className="flex items-center gap-2 text-ink-400">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-accent-mint text-xs font-bold text-mint-700">
              <Check size={14} aria-hidden />
            </span>
            <Link href="/cart" className="hover:underline">
              Keranjang
            </Link>
          </li>
          <span className="h-px w-8 bg-cream-200" />
          <li className="flex items-center gap-2 font-semibold">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-brand text-xs font-bold text-white">
              2
            </span>
            Pengiriman
          </li>
          <span className="h-px w-8 bg-cream-200" />
          <li className="flex items-center gap-2 text-ink-400">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-cream text-xs font-bold">
              3
            </span>
            Pembayaran
          </li>
        </ol>

        <h1 className="mt-6 font-display text-4xl font-extrabold">Checkout</h1>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_20rem]">
          <div className="space-y-6">
            {/* how to receive: ship, or collect at a visit (PRD "Ambil Sekalian Grooming") */}
            <section className="card rounded-lg p-6">
              <h2 className="font-display text-xl font-extrabold">Cara terima</h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setPickupId(null)}
                  aria-pressed={!pickupId}
                  className={`flex items-start gap-3 rounded-md border-2 p-4 text-left text-sm transition ${
                    !pickupId ? "border-brand bg-brand-soft" : "border-cream-200 hover:border-ink-400"
                  }`}
                >
                  <Truck size={20} aria-hidden className="mt-0.5 shrink-0 text-brand" />
                  <span>
                    <strong className="block">Kirim ke alamat</strong>
                    <span className="text-ink-500">Pakai kurir, ongkir sesuai berat.</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setPickupId((id) => id ?? visits[0]?.id ?? null)}
                  disabled={visits.length === 0}
                  aria-pressed={!!pickupId}
                  className={`flex items-start gap-3 rounded-md border-2 p-4 text-left text-sm transition disabled:opacity-60 ${
                    pickupId ? "border-brand bg-brand-soft" : "border-cream-200 hover:border-ink-400"
                  }`}
                >
                  <Store size={20} aria-hidden className="mt-0.5 shrink-0 text-brand" />
                  <span>
                    <strong className="block">Ambil sekalian grooming</strong>
                    <span className="text-ink-500">Diambil di toko saat kamu datang. Gratis ongkir.</span>
                  </span>
                </button>
              </div>
              {visits.length === 0 && (
                <p className="mt-3 text-sm text-ink-500">
                  Belum ada jadwal.{" "}
                  <Link href="/services" className="font-semibold text-brand">
                    Booking grooming dulu
                  </Link>{" "}
                  kalau mau ambil pesanan sekalian.
                </p>
              )}
              {pickupId && (
                <ul className="mt-4 space-y-2">
                  {visits.map((b) => (
                    <li key={b.id}>
                      <label
                        className={`flex cursor-pointer gap-3 rounded-md border-2 p-3 transition ${
                          pickupId === b.id
                            ? "border-brand bg-brand-soft"
                            : "border-cream-200 hover:border-ink-400"
                        }`}
                      >
                        <input
                          type="radio"
                          name="pickup"
                          checked={pickupId === b.id}
                          onChange={() => setPickupId(b.id)}
                          className="mt-1 h-4 w-4 accent-brand"
                        />
                        <span className="text-sm">
                          <strong className="block">
                            {b.service?.name ?? "Layanan"}
                            {b.pet?.name ? ` · ${b.pet.name}` : ""}
                          </strong>
                          <span className="block text-ink-500">
                            {shopLabel(b.service?.partner)} · {formatSlotDate(b.startsAt)}, jam{" "}
                            {formatSlotTime(b.startsAt)}
                          </span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {!pickupId && (
              <>
              {/* address */}
              <section className="card rounded-lg p-6">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-xl font-extrabold">Kirim ke</h2>
                  {addresses.length > 0 && !showForm && (
                    <button
                      onClick={() => setShowForm(true)}
                      className="text-sm font-semibold text-brand"
                    >
                      + Tambah baru
                    </button>
                  )}
                </div>

                {addresses.length > 0 && (
                  <ul className="mt-4 space-y-3">
                    {addresses.map((a) => (
                      <li key={a.id}>
                        <label
                          className={`flex cursor-pointer gap-3 rounded-md border-2 p-4 transition ${
                            selectedAddressId === a.id
                              ? "border-brand bg-brand-soft"
                              : "border-cream-200 hover:border-ink-400"
                          }`}
                        >
                          <input
                            type="radio"
                            name="address"
                            checked={selectedAddressId === a.id}
                            onChange={() => setSelectedAddressId(a.id)}
                            className="mt-1 h-4 w-4 accent-brand"
                          />
                          <span className="text-sm">
                            <strong className="mr-2">{a.label}</strong>
                            {a.isDefault && (
                              <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-ink-500">
                                Utama
                              </span>
                            )}
                            <span className="mt-1 block">
                              {a.recipientName} · {a.phone}
                            </span>
                            <span className="block text-ink-500">
                              {a.addressLine}, <span className="capitalize">{a.city}</span>
                              {a.postalCode ? ` ${a.postalCode}` : ""}
                            </span>
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                )}

                {showForm && (
                  <form onSubmit={handleSaveAddress} className="mt-4 space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="block">
                        <span className="text-xs font-bold uppercase tracking-wide text-ink-500">
                          Label
                        </span>
                        <input
                          required
                          value={form.label}
                          onChange={(e) => setForm({ ...form, label: e.target.value })}
                          className="field mt-1.5"
                          placeholder="Rumah"
                        />
                      </label>
                      <label className="block">
                        <span className="text-xs font-bold uppercase tracking-wide text-ink-500">
                          Penerima
                        </span>
                        <input
                          required
                          value={form.recipientName}
                          onChange={(e) =>
                            setForm({ ...form, recipientName: e.target.value })
                          }
                          className="field mt-1.5"
                        />
                      </label>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="block">
                        <span className="text-xs font-bold uppercase tracking-wide text-ink-500">
                          No. HP
                        </span>
                        <input
                          required
                          type="tel"
                          value={form.phone}
                          onChange={(e) => setForm({ ...form, phone: e.target.value })}
                          className="field mt-1.5"
                          placeholder="+62 812 …"
                        />
                      </label>
                      <label className="block">
                        <span className="text-xs font-bold uppercase tracking-wide text-ink-500">
                          Kota
                        </span>
                        {/* A select, not a free-text field: only these cities can be
                            priced, and typing anything else would fail at checkout. */}
                        <select
                          required
                          value={form.city}
                          onChange={(e) => setForm({ ...form, city: e.target.value })}
                          className="field mt-1.5 capitalize"
                        >
                          <option value="">Pilih kota…</option>
                          {cities.map((c) => (
                            <option key={c} value={c} className="capitalize">
                              {c}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <label className="block">
                      <span className="text-xs font-bold uppercase tracking-wide text-ink-500">
                        Alamat
                      </span>
                      <input
                        required
                        value={form.addressLine}
                        onChange={(e) =>
                          setForm({ ...form, addressLine: e.target.value })
                        }
                        className="field mt-1.5"
                        placeholder="Jl. Cipete Raya No. 14"
                      />
                    </label>
                    <label className="block sm:w-40">
                      <span className="text-xs font-bold uppercase tracking-wide text-ink-500">
                        Kode pos
                      </span>
                      <input
                        value={form.postalCode}
                        onChange={(e) =>
                          setForm({ ...form, postalCode: e.target.value })
                        }
                        className="field mt-1.5"
                        placeholder="12410"
                      />
                    </label>
                    <div className="flex gap-3">
                      <button
                        type="submit"
                        disabled={savingAddress}
                        className="btn-primary disabled:opacity-60"
                      >
                        {savingAddress ? "Menyimpan…" : "Simpan alamat"}
                      </button>
                      {addresses.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowForm(false)}
                          className="btn-ghost"
                        >
                          Batal
                        </button>
                      )}
                    </div>
                  </form>
                )}
              </section>

              {/* courier */}
              <section className="card rounded-lg p-6">
                <div className="flex items-baseline justify-between">
                  <h2 className="font-display text-xl font-extrabold">Pengiriman</h2>
                  <span className="text-sm text-ink-400">
                    Total {(totalWeight / 1000).toFixed(1)} kg
                  </span>
                </div>

                {!selectedAddress ? (
                  <p className="mt-4 text-sm text-ink-400">
                    Pilih alamat untuk melihat pilihan kurir.
                  </p>
                ) : loadingQuotes ? (
                  <div className="mt-4 space-y-2">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="h-14 animate-pulse rounded-md bg-cream" />
                    ))}
                  </div>
                ) : quoteError ? (
                  <p className="mt-4 alert-error">
                    {quoteError}
                  </p>
                ) : (
                  <ul className="mt-4 space-y-2">
                    {quotes.map((q) => (
                      <li key={q.courier}>
                        <label
                          className={`flex cursor-pointer items-center gap-3 rounded-md border-2 p-3 transition ${
                            courier === q.courier
                              ? "border-brand bg-brand-soft"
                              : "border-cream-200 hover:border-ink-400"
                          }`}
                        >
                          <input
                            type="radio"
                            name="courier"
                            checked={courier === q.courier}
                            onChange={() => setCourier(q.courier)}
                            className="h-4 w-4 accent-brand"
                          />
                          <span className="flex-1 text-sm">
                            <strong>{q.courier}</strong>
                            <span className="block text-ink-400">{q.eta}</span>
                          </span>
                          <span className="font-semibold">{formatIDR(q.cost)}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              </>
            )}
          </div>

          {/* summary */}
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <div className="card rounded-lg p-6">
              <h2 className="font-display text-xl font-extrabold">Ringkasan pesanan</h2>

              <ul className="mt-4 space-y-2 text-sm">
                {lines.map((l) => (
                  <li key={l.product.id} className="flex justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block truncate">{l.product.name}</span>
                      <span className="text-ink-400">× {l.quantity}</span>
                    </span>
                    <span className="whitespace-nowrap font-semibold">
                      {formatIDR(l.product.price * l.quantity)}
                    </span>
                  </li>
                ))}
              </ul>

              <dl className="mt-4 space-y-2 border-t border-cream-200 pt-4 text-sm">
                <div className="flex justify-between">
                  <dt className="text-ink-500">Produk</dt>
                  <dd className="font-semibold">{formatIDR(productsTotal)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-500">
                    {pickupId ? "Ambil di toko" : `Ongkir${courier ? ` · ${courier}` : ""}`}
                  </dt>
                  <dd className="font-semibold">
                    {pickupId ? "Gratis" : courier ? formatIDR(shippingCost) : "—"}
                  </dd>
                </div>
                {/* FR-3.2: products + shipping = total. */}
                <div className="flex items-baseline justify-between border-t border-cream-200 pt-3">
                  <dt className="font-semibold">Total</dt>
                  <dd className="font-display text-2xl font-extrabold">
                    {formatIDR(total)}
                  </dd>
                </div>
              </dl>

              {error && (
                <p
                  role="alert"
                  className="mt-4 alert-error"
                >
                  {error}
                </p>
              )}

              <button
                onClick={handlePlaceOrder}
                disabled={!canPlace}
                className="btn-primary mt-5 w-full disabled:opacity-60"
              >
                {placing ? "Membuat pesanan…" : "Lanjut ke pembayaran →"}
              </button>
              <p className="mt-2 text-center text-xs text-ink-400">
                Stok ditahan untukmu begitu pesanan dibuat.
              </p>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
