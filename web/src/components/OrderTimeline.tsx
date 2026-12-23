import { Check, X } from "lucide-react";
import type { Order } from "@/lib/types";

/**
 * Status timeline (FR-4.2, design slide 39).
 *
 * The design shows five steps: payment received, packed by warehouse, in transit, out
 * for delivery, delivered. Only four of those correspond to anything this system
 * knows. "Packed by warehouse" and "out for delivery" are warehouse and courier
 * events with no source — there is no warehouse integration and no courier tracking
 * feed — so they are omitted rather than shown as steps that can never light up.
 *
 * Every timestamp here comes from a recorded transition. None are derived or
 * estimated.
 */
interface Step {
  label: string;
  at?: string;
  detail?: string;
}

function formatWhen(iso?: string): string | undefined {
  if (!iso) return undefined;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return undefined;
  return d.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function OrderTimeline({ order }: { order: Order }) {
  if (order.status === "cancelled") {
    return (
      <ol className="mt-4 space-y-4">
        <TimelineRow
          done
          label="Pesanan dibuat"
          when={formatWhen(order.createdAt)}
          last={false}
        />
        <TimelineRow
          done
          tone="cancelled"
          label="Dibatalkan"
          when={formatWhen(order.cancelledAt)}
          detail="Pembayaran tidak selesai, jadi stok yang ditahan sudah dilepas."
          last
        />
      </ol>
    );
  }

  const pickup = !!order.pickupBookingId;
  const steps: Step[] = [
    { label: "Pesanan dibuat", at: order.createdAt },
    { label: "Pembayaran diterima", at: order.paidAt },
    {
      label: pickup ? "Siap diambil di toko" : "Dikirim",
      at: order.shippedAt,
      detail: order.trackingNumber
        ? `${order.courier} · ${order.trackingNumber}`
        : undefined,
    },
    { label: pickup ? "Diambil" : "Diterima", at: order.completedAt },
  ];

  return (
    <ol className="mt-4 space-y-4">
      {steps.map((step, i) => (
        <TimelineRow
          key={step.label}
          done={!!step.at}
          label={step.label}
          when={formatWhen(step.at)}
          detail={step.detail}
          last={i === steps.length - 1}
        />
      ))}
    </ol>
  );
}

function TimelineRow({
  done,
  label,
  when,
  detail,
  last,
  tone,
}: {
  done: boolean;
  label: string;
  when?: string;
  detail?: string;
  last: boolean;
  tone?: "cancelled";
}) {
  const dot = !done
    ? "border-2 border-cream-200 bg-white"
    : tone === "cancelled"
      ? "bg-ink-400"
      : "bg-success";

  return (
    <li className="relative flex gap-4">
      {!last && (
        <span
          aria-hidden
          className={`absolute left-[11px] top-6 h-full w-0.5 ${
            done ? "bg-success/30" : "bg-cream-200"
          }`}
        />
      )}
      <span
        className={`relative z-10 mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs text-white ${dot}`}
      >
        {done && (tone === "cancelled" ? <X size={14} aria-hidden /> : <Check size={14} aria-hidden />)}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block font-semibold ${done ? "" : "text-ink-400"}`}>
          {label}
        </span>
        {when ? (
          <span className="block text-sm text-ink-400">{when}</span>
        ) : (
          <span className="block text-sm text-ink-400">Belum</span>
        )}
        {detail && (
          <span className="mt-1 block font-mono text-xs text-ink-500">{detail}</span>
        )}
      </span>
    </li>
  );
}
