"use client";

import { Package } from "lucide-react";
import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { api } from "@/lib/api";
import { formatIDR, type Order, type OrderStatus } from "@/lib/types";

/** Tabs from design slide 39. "Active" is anything not yet finished either way. */
const TABS = {
  active: {
    label: "Active",
    matches: (s: OrderStatus) =>
      s === "waiting_for_payment" || s === "paid" || s === "shipped",
  },
  completed: { label: "Completed", matches: (s: OrderStatus) => s === "completed" },
  cancelled: { label: "Cancelled", matches: (s: OrderStatus) => s === "cancelled" },
} as const;

type TabKey = keyof typeof TABS;

const STATUS_TONE: Record<OrderStatus, string> = {
  waiting_for_payment: "bg-accent-gold/30 text-ink",
  paid: "bg-accent-mint text-mint-700",
  shipped: "bg-brand-soft text-brand",
  completed: "bg-accent-mint text-mint-700",
  cancelled: "bg-cream-200 text-ink-500",
};

const STATUS_LABEL: Record<OrderStatus, string> = {
  waiting_for_payment: "Waiting for payment",
  paid: "Paid",
  shipped: "Shipped",
  completed: "Completed",
  cancelled: "Cancelled",
};

function OrdersList() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tab = (searchParams.get("tab") || "active") as TabKey;

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .listOrders()
      .then(({ orders }) => {
        if (!cancelled) setOrders(orders);
      })
      .catch(() => {
        if (!cancelled) setError("Could not load your orders.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const counts = useMemo(() => {
    const out = {} as Record<TabKey, number>;
    for (const key of Object.keys(TABS) as TabKey[]) {
      out[key] = orders.filter((o) => TABS[key].matches(o.status)).length;
    }
    return out;
  }, [orders]);

  const visible = useMemo(
    () => orders.filter((o) => (TABS[tab] ?? TABS.active).matches(o.status)),
    [orders, tab]
  );

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="font-display text-4xl font-extrabold">Your orders</h1>

        <div className="mt-5 flex flex-wrap gap-2">
          {(Object.keys(TABS) as TabKey[]).map((key) => (
            <button
              key={key}
              onClick={() => router.push(key === "active" ? "/orders" : `/orders?tab=${key}`)}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                tab === key ? "bg-ink text-white" : "bg-white text-ink-700 shadow-card"
              }`}
            >
              {TABS[key].label}
              {counts[key] > 0 && ` · ${counts[key]}`}
            </button>
          ))}
        </div>

        {loading && (
          <div className="mt-6 space-y-3">
            {[0, 1].map((i) => (
              <div key={i} className="h-28 animate-pulse rounded-md bg-cream" />
            ))}
          </div>
        )}

        {!loading && error && (
          <p className="mt-6 rounded-sm bg-accent-coral/15 px-4 py-3 text-sm text-accent-coral">
            {error}
          </p>
        )}

        {!loading && !error && visible.length === 0 && (
          <div className="mt-8 rounded-lg bg-white p-10 text-center shadow-card">
            <Package size={48} aria-hidden className="mx-auto text-brand" />
            <p className="mt-4 font-display text-2xl font-extrabold">
              {orders.length === 0
                ? "No orders yet."
                : `Nothing ${TABS[tab]?.label.toLowerCase() ?? "here"}.`}
            </p>
            {orders.length === 0 && (
              <Link href="/products" className="btn-primary mt-6 inline-flex">
                Browse the catalog
              </Link>
            )}
          </div>
        )}

        {!loading && !error && visible.length > 0 && (
          <ul className="mt-6 space-y-3">
            {visible.map((order) => {
              const itemCount = (order.items ?? []).reduce(
                (n, i) => n + i.quantity,
                0
              );
              return (
                <li key={order.id}>
                  <Link
                    href={`/orders/${order.id}`}
                    className="block rounded-md bg-white p-5 shadow-card transition hover:shadow-lift"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-mono text-xs uppercase tracking-widest text-ink-400">
                          {order.id.slice(0, 8)}
                        </p>
                        <p className="mt-1 font-display text-lg font-extrabold">
                          {itemCount} {itemCount === 1 ? "item" : "items"} ·{" "}
                          {formatIDR(order.totalAmount)}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${
                          STATUS_TONE[order.status]
                        }`}
                      >
                        {STATUS_LABEL[order.status]}
                      </span>
                    </div>

                    {order.trackingNumber && (
                      <p className="mt-3 font-mono text-xs text-ink-500">
                        {order.courier} · {order.trackingNumber}
                      </p>
                    )}

                    {order.status === "waiting_for_payment" && (
                      <p className="mt-3 text-sm font-semibold text-brand">
                        Pay now →
                      </p>
                    )}
                    {order.status === "shipped" && (
                      <p className="mt-3 text-sm font-semibold text-brand">
                        Confirm delivery →
                      </p>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}

export default function OrdersPage() {
  // useSearchParams (the tab) needs a Suspense boundary for this route to prerender.
  return (
    <Suspense
      fallback={
        <div className="min-h-screen">
          <SiteHeader />
          <main className="mx-auto max-w-3xl px-4 py-8">
            <div className="h-40 animate-pulse rounded-lg bg-cream" />
          </main>
        </div>
      }
    >
      <OrdersList />
    </Suspense>
  );
}
