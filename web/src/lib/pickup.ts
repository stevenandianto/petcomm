import type { Booking } from "./types";

/**
 * "Ambil Sekalian Grooming": a shop order can be collected at one of the buyer's
 * visits instead of being shipped. These rules match the API's, so the checkout only
 * offers visits the server will accept.
 */
export const PICKUP_COURIER = "Ambil sekalian grooming";

const PICKUP_KEY = "pc_pickup_booking";

export function canPickupAt(b: Booking, now = new Date()): boolean {
  if (b.status === "cancelled" || b.status === "completed") return false;
  return new Date(b.startsAt).getTime() > now.getTime() - 12 * 60 * 60 * 1000;
}

/** Remembers which visit the buyer started shopping from, for the checkout. */
export function rememberPickup(bookingId: string) {
  try {
    sessionStorage.setItem(PICKUP_KEY, bookingId);
  } catch {
    // Private mode without storage: the checkout simply starts on delivery.
  }
}

export function rememberedPickup(): string | null {
  try {
    return sessionStorage.getItem(PICKUP_KEY);
  } catch {
    return null;
  }
}

export function forgetPickup() {
  try {
    sessionStorage.removeItem(PICKUP_KEY);
  } catch {
    // Nothing stored.
  }
}
