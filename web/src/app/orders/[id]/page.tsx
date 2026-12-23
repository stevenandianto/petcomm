"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { OrderTimeline } from "@/components/OrderTimeline";
import { OrderStatusPill } from "@/components/OrderStatusPill";
import { api, ApiError } from "@/lib/api";
import { ORDER_STATUS_LABEL, formatIDR, type Order, type OrderStatus } from "@/lib/types";

/**
 * Order detail. Deliberately minimal: the status timeline, courier tracking and the
 * "I received it" action from design slide 39 belong to the order-tracking work, and
 * payment (slide 37) does not exist yet. What is here is what the API can actually
 * answer today.
 */
const BLURB: Record<OrderStatus, string> = {
  waiting_for_payment:
    "Barangmu ditahan sampai pesanan dibayar. Pesanan yang tidak dibayar akan kedaluwarsa dan stoknya dilepas.",
  paid: "Pembayaran diterima. Paketmu sedang kami siapkan.",
  shipped: "Paket sedang dalam perjalanan. Lacak pakai nomor resi di bawah di situs kurirnya.",
  completed: "Paket sudah diterima. Terima kasih sudah belanja di sini.",
  cancelled: "Pesanan ini dibatalkan dan stoknya sudah dikembalikan.",
};

/** The same steps for an order collected at a grooming visit. */
const PICKUP_BLURB: Partial<Record<OrderStatus, string>> = {
  paid: "Pembayaran diterima. Toko menyiapkan pesananmu untuk diambil saat kamu datang.",
  shipped: "Pesananmu sudah siap di toko. Ambil saat kamu datang untuk jadwalmu.",
  completed: "Pesanan sudah diambil. Terima kasih sudah belanja di sini.",
};

function OrderDetail({ params }: { params: { id: string } }) {
  const searchParams = useSearchParams();
  const [order, setOrder] = useState<Order | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [confirmingReceipt, setConfirmingReceipt] = useState(false);
  const [receiptError, setReceiptError] = useState<string | null>(null);

  // Midtrans appends transaction params when it returns the customer here. Their
  // presence means "they just came back from paying" — but confirmation arrives by
  // webhook, asynchronously, so the status may still read waiting_for_payment for a
  // few seconds. Showing that flatly would look like the payment failed.
  const returnedFromGateway = searchParams.has("transaction_status");
  const [confirming, setConfirming] = useState(returnedFromGateway);
  const pollsLeft = useRef(10);

  const load = useCallback(async () => {
    const { order } = await api.getOrder(params.id);
    setOrder(order);
    return order;
  }, [params.id]);

  useEffect(() => {
    let cancelled = false;

    api
      .getOrder(params.id)
      .then(async ({ order }) => {
        if (cancelled) return;
        setOrder(order);

        // Order items store a product id and the price at purchase, not a name — the
        // price is frozen on purpose, so names are resolved separately for display.
        const resolved: Record<string, string> = {};
        await Promise.all(
          (order.items ?? []).map(async (item) => {
            try {
              const { product } = await api.getProduct(item.productId);
              resolved[item.productId] = product.name;
            } catch {
              resolved[item.productId] = "Produk sudah tidak ada di katalog";
            }
          })
        );
        if (!cancelled) setNames(resolved);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof ApiError && err.status === 404
            ? "Pesanan itu tidak ditemukan."
            : "Pesanan ini gagal dimuat."
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [params.id]);

  // Poll briefly while the webhook catches up, then stop and let the user refresh
  // rather than hammering the API forever.
  useEffect(() => {
    if (!confirming) return;
    if (!order) return;
    if (order.status !== "waiting_for_payment") {
      setConfirming(false);
      return;
    }
    if (pollsLeft.current <= 0) {
      setConfirming(false);
      return;
    }
    const timer = window.setTimeout(() => {
      pollsLeft.current -= 1;
      void load().catch(() => setConfirming(false));
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [confirming, order, load]);

  async function handlePay() {
    setPayError(null);
    setPaying(true);
    try {
      const { redirectUrl } = await api.payOrder(params.id);
      // Snap hosts the payment page, so the method picker (design slide 37) is
      // Midtrans's, not ours — card details never reach this app.
      window.location.href = redirectUrl;
    } catch (err) {
      if (err instanceof ApiError && err.status === 503) {
        setPayError(
          "Pembayaran belum diatur di server ini. Kunci payment gateway belum diisi."
        );
      } else if (err instanceof ApiError && err.status === 502) {
        setPayError("Payment gateway tidak merespons. Coba lagi, ya.");
      } else {
        setPayError(err instanceof Error ? err.message : "Pembayaran gagal dimulai.");
      }
      setPaying(false);
    }
  }

  async function handleReceived() {
    setReceiptError(null);
    setConfirmingReceipt(true);
    try {
      await api.confirmReceived(params.id);
      await load();
    } catch (err) {
      setReceiptError(
        err instanceof ApiError && err.status === 409
          ? "Pesanan ini belum bisa dikonfirmasi karena belum dikirim."
          : "Konfirmasi gagal. Coba lagi, ya."
      );
    } finally {
      setConfirmingReceipt(false);
    }
  }

  const status = order?.status ?? null;
  const itemsTotal = order ? order.totalAmount - order.shippingCost : 0;
  const payable = order?.status === "waiting_for_payment";
  const confirmable = order?.status === "shipped";
  const pickup = !!order?.pickupBookingId;

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-8">
        {loading && <div className="h-72 animate-pulse rounded-lg bg-cream" />}

        {!loading && error && (
          <div className="card rounded-lg p-10 text-center">
            <p className="font-display text-2xl font-extrabold">{error}</p>
            <Link href="/products" className="btn-primary mt-6 inline-flex">
              Kembali ke katalog
            </Link>
          </div>
        )}

        {!loading && order && status && (
          <>
            <div className="card rounded-lg p-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs uppercase tracking-widest text-ink-400">
                    Pesanan {order.id.slice(0, 8)}
                  </p>
                  <h1 className="mt-1 font-display text-3xl font-extrabold">
                    {pickup && status === "shipped" ? "Siap diambil" : ORDER_STATUS_LABEL[status]}
                  </h1>
                </div>
                <OrderStatusPill status={status} pickup={pickup} />
              </div>
              <p className="mt-3 text-ink-500">
                {confirming
                  ? "Sedang mengecek pembayaranmu… biasanya cuma beberapa detik."
                  : ((pickup && PICKUP_BLURB[status]) || BLURB[status])}
              </p>

              {payable && (
                <div className="mt-5">
                  <button
                    onClick={handlePay}
                    disabled={paying || confirming}
                    className="btn-primary w-full disabled:opacity-60 sm:w-auto"
                  >
                    {paying
                      ? "Membuka pembayaran…"
                      : confirming
                        ? "Mengecek…"
                        : order.paymentRedirectUrl
                          ? "Lanjutkan pembayaran →"
                          : `Bayar ${formatIDR(order.totalAmount)} →`}
                  </button>
                  <p className="mt-2 text-xs text-ink-400">
                    Kamu akan diarahkan ke Midtrans untuk memilih cara bayar. Data kartu
                    tidak pernah sampai ke PetCommerce.
                  </p>
                  {payError && (
                    <p
                      role="alert"
                      className="mt-3 alert-error"
                    >
                      {payError}
                    </p>
                  )}
                </div>
              )}

              {order.trackingNumber && (
                <div className="mt-4 rounded-md bg-accent-mint/60 px-4 py-3 text-sm">
                  <span className="font-mono text-xs font-bold uppercase tracking-wide text-mint-700">
                    {order.courier} · tracking number
                  </span>
                  <span className="mt-1 block font-mono font-bold">
                    {order.trackingNumber}
                  </span>
                </div>
              )}

              {confirmable && (
                <div className="mt-5">
                  <button
                    onClick={handleReceived}
                    disabled={confirmingReceipt}
                    className="btn-dark w-full disabled:opacity-60 sm:w-auto"
                  >
                    {confirmingReceipt
                      ? "Mengonfirmasi…"
                      : pickup
                        ? "Pesanan sudah diambil"
                        : "Pesanan sudah diterima"}
                  </button>
                  <p className="mt-2 text-xs text-ink-400">
                    Konfirmasi akan menutup pesanan. Cuma kamu yang bisa melakukannya, karena
                    kami tidak menerima data pelacakan dari kurir.
                  </p>
                  {receiptError && (
                    <p
                      role="alert"
                      className="mt-3 alert-error"
                    >
                      {receiptError}
                    </p>
                  )}
                </div>
              )}
            </div>

            <section className="mt-5 card rounded-lg p-7">
              <h2 className="font-display text-xl font-extrabold">Status</h2>
              <OrderTimeline order={order} />
            </section>

            <section className="mt-5 card rounded-lg p-7">
              <h2 className="font-display text-xl font-extrabold">Barang</h2>
              <ul className="mt-4 divide-y divide-cream-200 text-sm">
                {(order.items ?? []).map((item) => (
                  <li key={item.id} className="flex justify-between gap-3 py-3">
                    <span className="min-w-0">
                      <Link
                        href={`/products/${item.productId}`}
                        className="block truncate hover:underline"
                      >
                        {names[item.productId] ?? "…"}
                      </Link>
                      <span className="text-ink-400">
                        {formatIDR(item.priceAtPurchase)} × {item.quantity}
                      </span>
                    </span>
                    <span className="whitespace-nowrap font-semibold">
                      {formatIDR(item.priceAtPurchase * item.quantity)}
                    </span>
                  </li>
                ))}
              </ul>

              <dl className="mt-4 space-y-2 border-t border-cream-200 pt-4 text-sm">
                <div className="flex justify-between">
                  <dt className="text-ink-500">Produk</dt>
                  <dd className="font-semibold">{formatIDR(itemsTotal)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-500">
                    {pickup ? "Ambil di toko" : `Ongkir · ${order.courier}`}
                  </dt>
                  <dd className="font-semibold">
                    {pickup ? "Gratis" : formatIDR(order.shippingCost)}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between border-t border-cream-200 pt-3">
                  <dt className="font-semibold">Total</dt>
                  <dd className="font-display text-2xl font-extrabold">
                    {formatIDR(order.totalAmount)}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="mt-5 card rounded-lg p-7">
              <h2 className="font-display text-xl font-extrabold">
                {pickup ? "Ambil di" : "Dikirim ke"}
              </h2>
              <p className="mt-3 text-sm">
                <strong>{order.recipientName}</strong> · {order.phone}
                <span className="mt-1 block text-ink-500">
                  {order.addressLine}, <span className="capitalize">{order.city}</span>
                  {order.postalCode ? ` ${order.postalCode}` : ""}
                </span>
              </p>
            </section>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/orders" className="btn-ghost">
                ← Semua pesanan
              </Link>
              <Link href="/products" className="btn-ghost">
                Lanjut belanja
              </Link>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

export default function OrderDetailPage({ params }: { params: { id: string } }) {
  // useSearchParams (reading the gateway's return params) needs a Suspense boundary
  // or this route cannot be prerendered.
  return (
    <Suspense
      fallback={
        <div className="min-h-screen">
          <SiteHeader />
          <main className="mx-auto max-w-3xl px-4 py-8">
            <div className="h-72 animate-pulse rounded-lg bg-cream" />
          </main>
        </div>
      }
    >
      <OrderDetail params={params} />
    </Suspense>
  );
}
