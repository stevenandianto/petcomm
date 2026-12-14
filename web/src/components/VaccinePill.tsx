import { ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";
import { VACCINE_STATUS_LABEL, type VaccineStatus } from "@/lib/types";

const STYLE: Record<VaccineStatus, { tone: string; Icon: typeof ShieldCheck }> = {
  active: { tone: "bg-accent-mint text-mint-700", Icon: ShieldCheck },
  expired: { tone: "bg-accent-coral/15 text-accent-coral", Icon: ShieldAlert },
  none: { tone: "bg-cream-200 text-ink-500", Icon: ShieldQuestion },
};

/** The pet's vaccine status on the booking day, from its Pet Passport. */
export function VaccinePill({ status }: { status: VaccineStatus }) {
  const { tone, Icon } = STYLE[status] ?? STYLE.none;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${tone}`}>
      <Icon size={14} aria-hidden />
      {VACCINE_STATUS_LABEL[status] ?? status}
    </span>
  );
}
