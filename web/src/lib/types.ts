// Types mirror the backend models / PRD database schema.

export type PetType = "cat" | "dog" | "rabbit" | "bird" | "fish" | "other";

export type ProductCategory =
  | "food"
  | "treats"
  | "toys"
  | "health"
  | "accessories"
  | "grooming";

/** Indonesian UI labels. Indonesian has no plural, so one label serves "cat" and "cats". */
export const PET_TYPE_LABEL: Record<PetType, string> = {
  cat: "Kucing",
  dog: "Anjing",
  rabbit: "Kelinci",
  bird: "Burung",
  fish: "Ikan",
  other: "Lainnya",
};

export const CATEGORY_LABEL: Record<ProductCategory, string> = {
  food: "Makanan",
  treats: "Camilan",
  toys: "Mainan",
  health: "Kesehatan",
  accessories: "Aksesoris",
  grooming: "Grooming",
};

export interface Pet {
  id: string;
  userId: string;
  name: string;
  petType: PetType;
  breed?: string;
  ageYears?: number;
  photoUrl?: string;
  /** Pet Passport health profile. */
  weightKg?: number;
  allergies?: string;
}

/** partner: a partner shop's staff, who run that one shop's dashboard. */
export type UserRole = "customer" | "admin" | "partner";

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  /** The shop a partner staff login works for. */
  partnerId?: string;
  phone?: string;
  city?: string;
  marketingOptIn?: boolean;
  /** Preloaded by GET /auth/me so the personalised home has them on first paint. */
  pets?: Pet[];
  createdAt?: string;
}

export interface Product {
  id: string;
  brand: string;
  name: string;
  description: string;
  price: number; // IDR
  stock: number;
  weightGrams: number;
  category: ProductCategory;
  petCategory: PetType;
  rating: number;
  reviewCount: number;
  soldCount?: number;
  badge?: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export type OrderStatus =
  | "waiting_for_payment"
  | "paid"
  | "shipped"
  | "completed"
  /** Set when the gateway reports deny/expire/cancel; reserved stock is returned. */
  | "cancelled";

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  waiting_for_payment: "Menunggu pembayaran",
  paid: "Dibayar",
  shipped: "Dikirim",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

/**
 * Mirrors the Go model exactly. The previous shape invented a `productName` on each
 * item and a `timeline` array; the API returns neither, so any code relying on them
 * would have read undefined.
 */
export interface OrderItem {
  id: string;
  orderId: string;
  productId: string;
  quantity: number;
  priceAtPurchase: number;
  /** Filled in on a booking's pickup orders, so the shop knows what to hand over. */
  productName?: string;
}

export interface Order {
  id: string;
  userId: string;
  totalAmount: number;
  shippingCost: number;
  courier: string;
  /** Frozen copy of the destination — not a reference to a saved address. */
  recipientName: string;
  phone: string;
  addressLine: string;
  city: string;
  postalCode?: string;
  /** Set when the order is collected at this booking instead of shipped. */
  pickupBookingId?: string;
  /** Present once a gateway payment session has been created for this order. */
  paymentRedirectUrl?: string;
  trackingNumber?: string;
  status: OrderStatus;
  items?: OrderItem[];
  createdAt: string;
  /** Absent until the transition happens — that is what drives the timeline. */
  paidAt?: string;
  shippedAt?: string;
  completedAt?: string;
  cancelledAt?: string;
}

/** A saved shipping address (FR-3.2). */
export interface Address {
  id: string;
  userId: string;
  label: string;
  recipientName: string;
  phone: string;
  addressLine: string;
  city: string;
  postalCode?: string;
  isDefault: boolean;
  createdAt?: string;
}

/** One priced courier option for a destination and weight. */
export interface ShippingQuote {
  courier: string;
  cost: number;
  eta: string;
}

export const formatIDR = (n: number) =>
  "Rp" + n.toLocaleString("id-ID", { maximumFractionDigits: 0 });

// Service bookings (PRD Menu 2, Flow 3).

export type ServiceKind = "grooming" | "daycare" | "vet";

export const SERVICE_KIND_LABEL: Record<ServiceKind, string> = {
  grooming: "Grooming",
  daycare: "Daycare",
  vet: "Klinik",
};

/** A partner shop whose services customers book. */
export interface Partner {
  id: string;
  name: string;
  city: string;
  address: string;
}

/** "Paw Spa · Bandung", or just the name when no city is set. */
export const shopLabel = (p?: Partner | null) =>
  p ? [p.name, p.city].filter(Boolean).join(" · ") : "";

/** A shop as the admin sees it: its active services and staff logins. */
export interface PartnerRow extends Partner {
  services: number;
  staff: { id: string; name: string; email: string }[];
}

export interface Service {
  id: string;
  partnerId: string;
  partner?: Partner;
  kind: ServiceKind;
  name: string;
  description: string;
  price: number;
  durationMinutes: number;
  capacity: number;
  /** Empty means any pet type. */
  petCategory: PetType | "";
  /** Switched off by the shop: hidden from customers, kept for past bookings. */
  inactive?: boolean;
}

/** What the partner dashboard sends to create or change a service. */
export type ServiceInput = Omit<Service, "id" | "inactive" | "partner" | "partnerId"> & {
  inactive: boolean;
  /** Which shop a new service is for. The admin picks it; staff always add to their own. */
  partnerId?: string;
};

export interface Slot {
  startsAt: string;
  available: number;
}

export type BookingStatus =
  | "confirmed"
  | "checked_in"
  | "in_progress"
  | "ready_for_pickup"
  | "completed"
  | "cancelled";

export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  confirmed: "Terkonfirmasi",
  checked_in: "Sudah check-in",
  in_progress: "Sedang dikerjakan",
  ready_for_pickup: "Siap dijemput",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

export interface Booking {
  id: string;
  userId: string;
  petId: string;
  serviceId: string;
  startsAt: string;
  price: number;
  note: string;
  status: BookingStatus;
  service?: Service;
  pet?: Pet;
  createdAt: string;
  cancelledAt?: string;
  /** Set once Midtrans settles an online payment; absent means pay at the shop. */
  paidAt?: string;
  /** From the pet's passport on the booking day. */
  vaccineStatus?: VaccineStatus;
  /** Shop orders the customer collects at this visit. */
  pickupOrders?: Order[];
}

/** Booking times are shop times, so they always show in Jakarta time. */
export const formatSlotTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
  });

export const formatSlotDate = (iso: string) =>
  new Date(iso).toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "numeric",
    month: "long",
  });

// ---- Pet Passport (PRD Menu 3) ----------------------------------------------------

export type HealthRecordKind = "vaccine" | "flea" | "deworm";

export const HEALTH_RECORD_LABEL: Record<HealthRecordKind, string> = {
  vaccine: "Vaksin",
  flea: "Obat kutu",
  deworm: "Obat cacing",
};

export interface HealthRecord {
  id: string;
  petId: string;
  kind: HealthRecordKind;
  name: string;
  /** Calendar day, YYYY-MM-DD. */
  givenOn: string;
  /** Calendar day, or empty when no next dose is planned. */
  nextDueOn: string;
  note: string;
  createdAt: string;
}

/** The next planned dose of one kind for one of the user's pets (Home card). */
export interface UpcomingDose {
  petId: string;
  petName: string;
  kind: HealthRecordKind;
  name: string;
  nextDueOn: string;
}

export type VaccineStatus = "none" | "active" | "expired";

export const VACCINE_STATUS_LABEL: Record<VaccineStatus, string> = {
  none: "Belum ada vaksin",
  active: "Vaksin aktif",
  expired: "Vaksin lewat",
};

/** Today as YYYY-MM-DD in Jakarta, the shop's calendar. */
export const todayInJakarta = (now = new Date()) =>
  now.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });

export type DueState = "overdue" | "soon" | "ok";

/** How close a next dose is: past due, within two weeks, or further off. */
export function dueState(nextDueOn: string, today = todayInJakarta()): DueState | null {
  if (!nextDueOn) return null;
  if (nextDueOn < today) return "overdue";
  const soon = new Date(`${today}T00:00:00Z`);
  soon.setUTCDate(soon.getUTCDate() + 14);
  return nextDueOn <= soon.toISOString().slice(0, 10) ? "soon" : "ok";
}

// ---- Partner dashboard -------------------------------------------------------------

export interface PartnerSummary {
  date: string;
  bookingsToday: number;
  bookingsWaiting: number;
  bookingsInShop: number;
  bookingsReady: number;
  ordersToShip: number;
  /** Orders and bookings paid online today. Pay-at-shop money is not counted. */
  onlineRevenue: number;
  lowStock: { id: string; name: string; stock: number }[];
  lowStockAt: number;
  customersTotal: number;
  servicesInactive: number;
}

export interface CustomerPet {
  id: string;
  name: string;
  petType: PetType;
  breed: string;
  allergies: string;
  vaccineStatus: VaccineStatus;
  /** Soonest next dose (vaccine, flea or deworm). */
  nextDueOn?: string;
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  joinedAt: string;
  pets: CustomerPet[];
  bookings: number;
  orders: number;
  spent: number;
  lastVisitAt?: string;
  lastOrderAt?: string;
}

/** "14 Des 2026" for a YYYY-MM-DD day, without shifting it across time zones. */
export const formatDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("id-ID", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
