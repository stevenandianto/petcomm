"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { api, ApiError } from "@/lib/api";
import { formatIDR, type Order, type OrderStatus } from "@/lib/types";

/**
 * Order management (PRD §4): see paid orders, enter a tracking number to mark them
 * shipped.
 *
 * Until this existed there was no operational way to ship anything — the endpoint
 * worked, but only via curl, so in practice no order could ever leave
 * waiting-to-be-shipped.
 */
const FILTERS: { key: OrderStatus | "all"; label: string }[] = [
  { key: "paid", label: "To ship" },
  { key: "shipped", label: "Shipped" },
  { key: "completed", label: "Completed" },
  { key: "waiting_for_payment", label: "Unpaid" },
  { key: "cancelled", label: "Cancelled" },
  { key: "all", label: "All" },
];

const STATUS_TONE: Record<OrderStatus, string> = {
  waiting_for_payment: "bg-accent-gold/30 text-ink",
  paid: "bg-accent-mint text-emerald-800",
  shipped: "bg-brand-soft text-brand",
  completed: "bg-accent-mint text-emerald-800",
  cancelled: "bg-cream-200 text-ink-500",
};

export default function AdminOrdersPage() {
  const [filter, setFilter] = useState<OrderStatus | "all">("paid");
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [openId, setOpenId] = useState<string | null>(null);
  const [tracking, setTracking] = useState("");
  const [courier, setCourier] = useState("");
  const [shipping, setShipping] = useState(false);
  const [shipError, setShipError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { orders } = await api.admin.listOrders(
        filter === "all" ? undefined : filter
      );
      setOrders(orders);
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 403
          ? "This account does not have the admin role."
          : "Could not load orders."
      );
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void load();
  }, [load]);

  function openShipForm(order: Order) {
    setOpenId(order.id);
    setTracking("");
    // Prefill with the courier the customer actually chose and paid for.
    setCourier(order.courier || "");
    setShipError(null);
  }

  async function submitShip(order: Order) {
    setShipError(null);
    setShipping(true);
    try {
      await api.admin.shipOrder(order.id, {
        trackingNumber: tracking.trim(),
        courier: courier.trim() || undefined,
      });
      setOpenId(null);
      await load();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setShipError(
          "This order is no longer awaiting shipment — it may already have a tracking number. Reload to see its current state."
        );
      } else if (err instanceof ApiError && err.status === 400) {
        setShipError("That tracking number looks too short to be real.");
      } else {
        setShipError("Could not mark it shipped. Please try again.");
      }
    } finally {
      setShipping(false);
    }
  }

  return (
    <AdminShell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold">Orders</h1>
          <p className="mt-1 text-sm text-ink-500">
            Enter a courier tracking number to move a paid order to shipped.
          </p>
        </div>
        <button onClick={() => void load()} className="btn-ghost px-4 py-2 text-sm">
          Refresh
        </button>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
              filter === f.key ? "bg-ink text-white" : "bg-white text-ink-700 shadow-card"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading && (
        <div className="mt-6 space-y-3">
          {[0, 1].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-white" />
          ))}
        </div>
      )}

      {!loading && error && (
        <p className="mt-6 rounded-xl bg-accent-coral/15 px-4 py-3 text-sm text-accent-coral">
          {error}
        </p>
      )}

      {!loading && !error && orders.length === 0 && (
        <p className="mt-10 rounded-3xl bg-white p-10 text-center text-ink-400 shadow-card">
          {filter === "paid"
            ? "Nothing waiting to ship."
            : "No orders with that status."}
        </p>
      )}

      {!loading && !error && orders.length > 0 && (
        <ul className="mt-6 space-y-3">
          {orders.map((order) => {
            const itemCount = (order.items ?? []).reduce((n, i) => n + i.quantity, 0);
            return (
              <li key={order.id} className="rounded-2xl bg-white p-5 shadow-card">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-mono text-xs uppercase tracking-widest text-ink-400">
                      {order.id.slice(0, 8)} ·{" "}
                      {new Date(order.createdAt).toLocaleString("id-ID", {
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                    <p className="mt-1 font-display text-lg font-extrabold">
                      {itemCount} {itemCount === 1 ? "item" : "items"} ·{" "}
                      {formatIDR(order.totalAmount)}
                    </p>
                    {/* Everything the warehouse needs to put on the parcel. */}
                    <p className="mt-2 text-sm">
                      <strong>{order.recipientName}</strong> · {order.phone}
                    </p>
                    <p className="text-sm text-ink-500">
                      {order.addressLine}, <span className="capitalize">{order.city}</span>
                      {order.postalCode ? ` ${order.postalCode}` : ""}
                    </p>
                    <p className="mt-1 text-sm text-ink-500">
                      Courier chosen: <strong>{order.courier}</strong> ·{" "}
                      {formatIDR(order.shippingCost)}
                    </p>
                    {order.trackingNumber && (
                      <p className="mt-2 font-mono text-xs font-bold">
                        {order.trackingNumber}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${
                        STATUS_TONE[order.status]
                      }`}
                    >
                      {order.status.replace(/_/g, " ")}
                    </span>
                    {order.status === "paid" && openId !== order.id && (
                      <button
                        onClick={() => openShipForm(order)}
                        className="btn-primary px-4 py-2 text-sm"
                      >
                        Mark shipped
                      </button>
                    )}
                  </div>
                </div>

                {openId === order.id && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void submitShip(order);
                    }}
                    className="mt-4 border-t border-cream-200 pt-4"
                  >
                    <div className="flex flex-wrap items-end gap-3">
                      <label className="flex-1">
                        <span className="text-xs font-bold uppercase tracking-wide text-ink-500">
                          Tracking number
                        </span>
                        <input
                          required
                          minLength={4}
                          autoFocus
                          value={tracking}
                          onChange={(e) => setTracking(e.target.value)}
                          className="field mt-1.5 font-mono"
                          placeholder="JNEREG24K821P9824"
                        />
                      </label>
                      <label className="w-44">
                        <span className="text-xs font-bold uppercase tracking-wide text-ink-500">
                          Courier
                        </span>
                        <input
                          value={courier}
                          onChange={(e) => setCourier(e.target.value)}
                          className="field mt-1.5"
                        />
                      </label>
                      <button
                        type="submit"
                        disabled={shipping || tracking.trim().length < 4}
                        className="btn-primary px-5 py-3 disabled:opacity-60"
                      >
                        {shipping ? "Saving…" : "Confirm shipped"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setOpenId(null)}
                        className="btn-ghost px-4 py-3"
                      >
                        Cancel
                      </button>
                    </div>
                    <p className="mt-2 text-xs text-ink-400">
                      The customer sees this number on their order, and can then confirm
                      delivery themselves.
                    </p>
                    {shipError && (
                      <p
                        role="alert"
                        className="mt-3 rounded-xl bg-accent-coral/15 px-4 py-3 text-sm font-medium text-accent-coral"
                      >
                        {shipError}
                      </p>
                    )}
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </AdminShell>
  );
}
