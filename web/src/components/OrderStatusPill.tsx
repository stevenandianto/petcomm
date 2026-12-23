import { ORDER_STATUS_LABEL, type OrderStatus } from "@/lib/types";

const TONE: Record<OrderStatus, string> = {
  waiting_for_payment: "bg-accent-gold/30 text-ink",
  paid: "bg-accent-mint text-mint-700",
  shipped: "bg-brand-soft text-brand",
  completed: "bg-accent-mint text-mint-700",
  cancelled: "bg-cream-200 text-ink-500",
};

/** The coloured status badge shared by the order list, order detail and admin. */
export function OrderStatusPill({ status, pickup = false }: { status: OrderStatus; pickup?: boolean }) {
  // A pickup order is never "sent": "shipped" means packed and waiting at the shop.
  const label = pickup && status === "shipped" ? "Siap diambil" : ORDER_STATUS_LABEL[status];
  return (
    <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${TONE[status]}`}>
      {label}
    </span>
  );
}
