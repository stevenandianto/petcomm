import { BOOKING_STATUS_LABEL, type BookingStatus } from "@/lib/types";

const TONE: Record<BookingStatus, string> = {
  confirmed: "bg-brand-soft text-brand",
  checked_in: "bg-accent-gold/30 text-ink",
  in_progress: "bg-accent-gold/30 text-ink",
  ready_for_pickup: "bg-accent-mint text-mint-700",
  completed: "bg-accent-mint text-mint-700",
  cancelled: "bg-cream-200 text-ink-500",
};

export function BookingStatusPill({ status }: { status: BookingStatus }) {
  return (
    <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${TONE[status]}`}>
      {BOOKING_STATUS_LABEL[status]}
    </span>
  );
}
