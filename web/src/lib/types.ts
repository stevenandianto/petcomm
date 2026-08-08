// Types mirror the backend models / PRD database schema.

export type PetType = "cat" | "dog" | "rabbit" | "bird" | "fish" | "other";

export type ProductCategory =
  | "food"
  | "treats"
  | "toys"
  | "health"
  | "accessories"
  | "grooming";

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
  gradient?: string; // tailwind gradient classes for the placeholder visual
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

export interface OrderTimelineStep {
  label: string;
  detail: string;
  done: boolean;
}

export interface Order {
  id: string;
  userId: string;
  totalAmount: number;
  status: OrderStatus;
  trackingNumber?: string;
  courier?: string;
  items: { productName: string; quantity: number; priceAtPurchase: number }[];
  timeline: OrderTimelineStep[];
}

export const formatIDR = (n: number) =>
  "Rp" + n.toLocaleString("id-ID", { maximumFractionDigits: 0 });
