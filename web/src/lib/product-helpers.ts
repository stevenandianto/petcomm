import { Product } from "./types";

const CATEGORY_GRADIENTS: Record<string, string> = {
  food: "from-accent-gold to-accent-coral",
  treats: "from-amber-300 to-amber-600",
  toys: "from-violet-300 to-violet-500",
  health: "from-emerald-200 to-emerald-500",
  accessories: "from-teal-200 to-teal-500",
  grooming: "from-orange-300 to-rose-500",
};

export function enrichProduct(p: Product): Product {
  return {
    ...p,
    gradient: p.gradient ?? CATEGORY_GRADIENTS[p.category] ?? "from-gray-200 to-gray-400",
    badge: p.badge ?? (p.stock < 10 ? `Only ${p.stock} left` : undefined),
  };
}
