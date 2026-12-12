import { Bird, Cat, Dog, Fish, PawPrint, Rabbit, type LucideIcon, type LucideProps } from "lucide-react";
import type { PetType } from "@/lib/types";

const SPECIES_ICON: Record<PetType, LucideIcon> = { cat: Cat, dog: Dog, rabbit: Rabbit, bird: Bird, fish: Fish, other: PawPrint };

export function PetIcon({ type, ...props }: { type: PetType } & LucideProps) {
  const Icon = SPECIES_ICON[type] ?? PawPrint; // backend may add species
  return <Icon aria-hidden {...props} />;
}
