import { dueState, formatDay } from "@/lib/types";

const TONE = {
  overdue: "bg-accent-coral/15 text-accent-coral",
  soon: "bg-accent-gold/30 text-ink",
  ok: "bg-accent-mint text-mint-700",
} as const;

/** "Berikutnya 14 Des 2026", coloured by how close it is. Nothing when none planned. */
export function DueBadge({ nextDueOn }: { nextDueOn: string }) {
  const state = dueState(nextDueOn);
  if (!state) return null;
  const label = state === "overdue" ? "Lewat jadwal" : "Berikutnya";
  return (
    <span className={`rounded-full px-3 py-1 text-xs font-bold ${TONE[state]}`}>
      {label} {formatDay(nextDueOn)}
    </span>
  );
}
