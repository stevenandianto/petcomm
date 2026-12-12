import { Product } from "./types";

export const isLowStock = (p: Product) => p.stock > 0 && p.stock < 10;

export function enrichProduct(p: Product): Product {
  return {
    ...p,
    badge: p.badge ?? (isLowStock(p) ? `Only ${p.stock} left` : undefined),
  };
}
