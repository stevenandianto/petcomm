"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { api, ApiError } from "@/lib/api";
import { formatIDR, type Order, type OrderStatus } from "@/lib/types";

/**
 * Order detail. Deliberately minimal: the status timeline, courier tracking and the
 * "I received it" action from design slide 39 belong to the order-tracking work, and
 * payment (slide 37) does not exist yet. What is here is what the API can actually
 * answer today.
 */
const STATUS: Record<OrderStatus, { label: string; tone: string; blurb: string }> = {
  waiting_for_payment: {
    label: "Waiting for payment",
    tone: "bg-accent-gold/30 text-ink",
    blurb:
      "Your items are reserved. Payment isn't available in the app yet — the team will be in touch to arrange it.",
  },
  paid: {
    label: "Paid",
    tone: "bg-accent-mint text-emerald-800",
    blurb: "Payment received. We're preparing your parcel.",
  },
  shipped: {
    label: "Shipped",
    tone: "bg-brand-soft text-brand",
    blurb: "On its way. Use the tracking number below with your courier.",
  },
  completed: {
    label: "Completed",
    tone: "bg-accent-mint text-emerald-800",
    blurb: "Delivered. Thanks for shopping with us.",
  },
  cancelled: {
    label: "Cancelled",
    tone: "bg-cream-200 text-ink-500",
    blurb: "This order was cancelled and the stock returned to inventory.",
  },
};

export default function OrderDetailPage({ params }: { params: { id: string } }) {
  const [order, setOrder] = useState<Order | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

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
              resolved[item.productId] = "Item no longer in the catalog";
            }
          })
        );
        if (!cancelled) setNames(resolved);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof ApiError && err.status === 404
            ? "We couldn't find that order."
            : "Could not load this order."
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [params.id]);

  const status = order ? STATUS[order.status] : null;
  const itemsTotal = order ? order.totalAmount - order.shippingCost : 0;

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-8">
        {loading && <div className="h-72 animate-pulse rounded-3xl bg-cream" />}

        {!loading && error && (
          <div className="rounded-3xl bg-white p-10 text-center shadow-card">
            <p className="font-display text-2xl font-extrabold">{error}</p>
            <Link href="/products" className="btn-primary mt-6 inline-flex">
              Back to the catalog
            </Link>
          </div>
        )}

        {!loading && order && status && (
          <>
            <div className="rounded-3xl bg-white p-7 shadow-card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs uppercase tracking-widest text-ink-400">
                    Order {order.id.slice(0, 8)}
                  </p>
                  <h1 className="mt-1 font-display text-3xl font-extrabold">
                    {status.label}
                  </h1>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${status.tone}`}
                >
                  {status.label}
                </span>
              </div>
              <p className="mt-3 text-ink-500">{status.blurb}</p>

              {order.trackingNumber && (
                <div className="mt-4 rounded-2xl bg-accent-mint/60 px-4 py-3 text-sm">
                  <span className="font-mono text-xs font-bold uppercase tracking-wide text-emerald-800">
                    {order.courier} · tracking number
                  </span>
                  <span className="mt-1 block font-mono font-bold">
                    {order.trackingNumber}
                  </span>
                </div>
              )}
            </div>

            <section className="mt-5 rounded-3xl bg-white p-7 shadow-card">
              <h2 className="font-display text-xl font-extrabold">Items</h2>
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
                  <dt className="text-ink-500">Products</dt>
                  <dd className="font-semibold">{formatIDR(itemsTotal)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-500">Shipping · {order.courier}</dt>
                  <dd className="font-semibold">{formatIDR(order.shippingCost)}</dd>
                </div>
                <div className="flex items-baseline justify-between border-t border-cream-200 pt-3">
                  <dt className="font-semibold">Total</dt>
                  <dd className="font-display text-2xl font-extrabold">
                    {formatIDR(order.totalAmount)}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="mt-5 rounded-3xl bg-white p-7 shadow-card">
              <h2 className="font-display text-xl font-extrabold">Shipping to</h2>
              <p className="mt-3 text-sm">
                <strong>{order.recipientName}</strong> · {order.phone}
                <span className="mt-1 block text-ink-500">
                  {order.addressLine}, <span className="capitalize">{order.city}</span>
                  {order.postalCode ? ` ${order.postalCode}` : ""}
                </span>
              </p>
            </section>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/products" className="btn-ghost">
                Keep shopping
              </Link>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
