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
}

export type UserRole = "customer" | "admin";

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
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

export interface Service {
  id: string;
  kind: ServiceKind;
  name: string;
  description: string;
  price: number;
  durationMinutes: number;
  capacity: number;
  /** Empty means any pet type. */
  petCategory: PetType | "";
}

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
