import {
  Address,
  Booking,
  BookingStatus,
  Customer,
  HealthRecord,
  HealthRecordKind,
  UpcomingDose,
  Order,
  Partner,
  PartnerRow,
  PartnerSummary,
  OrderStatus,
  Pet,
  PetType,
  Product,
  ProductCategory,
  Service,
  ServiceInput,
  ShippingQuote,
  Slot,
  User,
} from "./types";

const PUBLIC_API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080/api/v1";

/**
 * On a single-host deploy the browser calls the API through this app's own origin
 * ("/api/v1", proxied by the rewrite in next.config.mjs), so the auth cookie is
 * first-party. Server-side rendering has no origin to resolve that against, so it
 * goes straight to the API at API_ORIGIN instead.
 */
const API_URL =
  typeof window === "undefined" && process.env.API_ORIGIN && PUBLIC_API_URL.startsWith("/")
    ? process.env.API_ORIGIN.replace(/\/$/, "") + PUBLIC_API_URL
    : PUBLIC_API_URL;

/**
 * Uploaded files are served from the API's own origin, not the web app's, so a
 * stored path like "/uploads/abc.jpg" has to be resolved against it. Strips the
 * "/api/v1" suffix to get back to the origin.
 */
export function assetUrl(path?: string | null): string | undefined {
  if (!path) return undefined;
  if (/^https?:\/\//i.test(path)) return path;
  return PUBLIC_API_URL.replace(/\/api\/v1\/?$/, "") + path;
}

/**
 * ApiError carries the pieces a form actually needs to render a useful message.
 * The previous `Error("401: {\"error\":\"…\"}")` forced callers to parse a string,
 * so nothing did, and every failure surfaced as a generic message.
 */
export class ApiError extends Error {
  readonly status: number;
  /** Seconds to wait, from a 429. */
  readonly retryAfter?: number;

  constructor(status: number, message: string, retryAfter?: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.retryAfter = retryAfter;
  }

  get isUnauthorized() {
    return this.status === 401;
  }
  get isRateLimited() {
    return this.status === 429;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers || {}),
      },
      credentials: "include", // httpOnly JWT cookie per PRD security spec
    });
  } catch {
    // fetch only rejects on network-level failure, which is worth distinguishing
    // from an HTTP error the server chose to send.
    throw new ApiError(0, "Server tidak bisa dihubungi. Cek koneksimu.");
  }

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new ApiError(
      res.status,
      body?.error || res.statusText || "Ada yang salah",
      body?.retryAfter
    );
  }

  // 204 and empty bodies would blow up res.json().
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** The five fields FR-1.2 asks for, minus the photo (uploaded separately). */
export interface PetInput {
  name: string;
  petType: PetType;
  breed?: string;
  ageYears?: number;
}

/**
 * The writable fields of a product. Rating and reviewCount are absent on purpose:
 * they would have to come from real reviews, and the API refuses to let an admin type
 * them in.
 */
export interface ProductInput {
  brand?: string;
  name: string;
  description?: string;
  price: number;
  stock: number;
  weightGrams: number;
  category: ProductCategory;
  petCategory: PetType;
}

export interface AddressInput {
  label: string;
  recipientName: string;
  phone: string;
  addressLine: string;
  city: string;
  postalCode?: string;
  isDefault?: boolean;
}

/**
 * Note the absence of a shippingCost or totalAmount field. Both are computed
 * server-side from the destination and the products' own prices and weights; a client
 * that could name its own shipping cost could name zero.
 */
export interface CheckoutInput {
  items: { productId: string; quantity: number }[];
  /** Shipped orders name a courier and an address. */
  courier?: string;
  address?: {
    recipientName: string;
    phone: string;
    addressLine: string;
    city: string;
    postalCode?: string;
  };
  /** Collected at this booking instead: free, no address needed. */
  pickupBookingId?: string;
}

export const api = {
  // FR-1.1 Authentication
  register: (body: {
    email: string;
    password: string;
    name: string;
    phone?: string;
    city?: string;
    marketingOptIn?: boolean;
  }) =>
    request<{ user: User }>("/auth/register", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  login: (body: { email: string; password: string; keepSignedIn?: boolean }) =>
    request<{ user: User }>("/auth/login", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  /** The JWT lives in an httpOnly cookie, so this is the only way to read the session. */
  me: () => request<{ user: User }>("/auth/me"),
  logout: () => request<{ ok: boolean }>("/auth/logout", { method: "POST" }),

  // FR-2.1 Catalog (filterable by pet_category)
  listProducts: (params?: { petCategory?: string; category?: string; q?: string }) => {
    const qs = new URLSearchParams(
      Object.entries(params || {}).filter(([, v]) => v) as [string, string][]
    );
    return request<{ products: Product[] }>(`/products?${qs.toString()}`);
  },
  getProduct: (id: string) => request<{ product: Product }>(`/products/${id}`),

  // FR-1.2 Pet profile
  listPets: () => request<{ pets: Pet[] }>("/pets"),
  createPet: (body: PetInput) =>
    request<{ pet: Pet }>("/pets", { method: "POST", body: JSON.stringify(body) }),
  updatePet: (id: string, body: PetInput) =>
    request<{ pet: Pet }>(`/pets/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  deletePet: (id: string) =>
    request<{ ok: boolean }>(`/pets/${id}`, { method: "DELETE" }),
  /**
   * Multipart, so it cannot go through `request`: setting Content-Type by hand
   * would omit the boundary the browser generates and the server would fail to
   * parse the body.
   */
  uploadPetPhoto: async (id: string, file: File) => {
    const form = new FormData();
    form.append("photo", file);

    let res: Response;
    try {
      res = await fetch(`${API_URL}/pets/${id}/photo`, {
        method: "POST",
        body: form,
        credentials: "include",
      });
    } catch {
      throw new ApiError(0, "Server tidak bisa dihubungi. Cek koneksimu.");
    }
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new ApiError(res.status, body?.error || "Foto gagal diunggah");
    }
    return (await res.json()) as { pet: Pet };
  },

  // FR-3.2 Saved addresses
  listAddresses: () => request<{ addresses: Address[] }>("/addresses"),
  createAddress: (body: AddressInput) =>
    request<{ address: Address }>("/addresses", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  updateAddress: (id: string, body: AddressInput) =>
    request<{ address: Address }>(`/addresses/${id}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  deleteAddress: (id: string) =>
    request<{ ok: boolean }>(`/addresses/${id}`, { method: "DELETE" }),

  // FR-3.2 Shipping
  shippingQuotes: (city: string, weightGrams: number) =>
    request<{ quotes: ShippingQuote[]; error?: string; cities?: string[] }>(
      `/shipping/quotes?city=${encodeURIComponent(city)}&weightGrams=${weightGrams}`
    ),
  shippingCities: () => request<{ cities: string[] }>("/shipping/cities"),

  // FR-3 / FR-4 Checkout & orders
  checkout: (body: CheckoutInput) =>
    request<{ order: Order; paymentHint?: string }>("/orders/checkout", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  listOrders: () => request<{ orders: Order[] }>("/orders"),
  getOrder: (id: string) => request<{ order: Order }>(`/orders/${id}`),

  /**
   * FR-4.1. Creates the gateway payment session, or returns the existing one — the
   * endpoint is idempotent, because Midtrans refuses a second transaction for an
   * order_id it already holds.
   */
  payOrder: (id: string) =>
    request<{ redirectUrl: string; token: string; reused?: boolean }>(
      `/orders/${id}/payment`,
      { method: "POST" }
    ),
  /** FR-4.2: the buyer confirming delivery, shipped → completed. */
  confirmReceived: (id: string) =>
    request<{ ok: boolean; status: string }>(`/orders/${id}/received`, {
      method: "POST",
    }),

  // Service bookings (PRD Flow 3). Paid online via Midtrans, or at the shop.
  listServices: () => request<{ services: Service[] }>("/services"),
  serviceSlots: (id: string, date: string) =>
    request<{ slots: Slot[] }>(`/services/${id}/slots?date=${date}`),
  createBooking: (body: { serviceId: string; petId: string; startsAt: string; note?: string }) =>
    request<{ booking: Booking }>("/bookings", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  listBookings: () => request<{ bookings: Booking[] }>("/bookings"),
  cancelBooking: (id: string) =>
    request<{ ok: boolean }>(`/bookings/${id}/cancel`, { method: "POST" }),
  /** Midtrans Snap page for a booking; idempotent like payOrder. */
  payBooking: (id: string) =>
    request<{ redirectUrl: string; token: string; reused?: boolean }>(
      `/bookings/${id}/payment`,
      { method: "POST" }
    ),

  // Pet Passport (PRD Menu 3).
  passport: (petId: string) =>
    request<{ pet: Pet; records: HealthRecord[] }>(`/pets/${petId}/passport`),
  upcomingDoses: () => request<{ upcoming: UpcomingDose[] }>("/passport/upcoming"),
  updateHealth: (petId: string, body: { weightKg: number; allergies: string }) =>
    request<{ pet: Pet }>(`/pets/${petId}/health`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  addHealthRecord: (
    petId: string,
    body: { kind: HealthRecordKind; name: string; givenOn: string; nextDueOn?: string; note?: string }
  ) =>
    request<{ record: HealthRecord }>(`/pets/${petId}/records`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  deleteHealthRecord: (petId: string, recordId: string) =>
    request<{ ok: boolean }>(`/pets/${petId}/records/${recordId}`, { method: "DELETE" }),

  // PRD §4 Admin panel. Every one of these is role-gated server-side; the UI hiding
  // them is convenience, not access control.
  admin: {
    createProduct: (body: ProductInput) =>
      request<{ product: Product }>("/admin/products", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    updateProduct: (id: string, body: ProductInput) =>
      request<{ product: Product }>(`/admin/products/${id}`, {
        method: "PUT",
        body: JSON.stringify(body),
      }),
    deleteProduct: (id: string) =>
      request<{ ok: boolean }>(`/admin/products/${id}`, { method: "DELETE" }),
    listOrders: (status?: OrderStatus) =>
      request<{ orders: Order[]; limit: number }>(
        `/admin/orders${status ? `?status=${status}` : ""}`
      ),
    shipOrder: (id: string, body: { trackingNumber: string; courier?: string }) =>
      request<{ ok: boolean }>(`/admin/orders/${id}/ship`, {
        method: "PUT",
        body: JSON.stringify(body),
      }),
    listBookings: (filter: { status?: BookingStatus; date?: string } = {}) => {
      const params = new URLSearchParams();
      if (filter.status) params.set("status", filter.status);
      if (filter.date) params.set("date", filter.date);
      const qs = params.toString();
      return request<{ bookings: Booking[]; limit: number }>(
        `/admin/bookings${qs ? `?${qs}` : ""}`
      );
    },
    advanceBooking: (id: string) =>
      request<{ status: BookingStatus }>(`/admin/bookings/${id}/advance`, {
        method: "POST",
      }),
    cancelBooking: (id: string) =>
      request<{ ok: boolean }>(`/admin/bookings/${id}/cancel`, { method: "POST" }),
    summary: () => request<PartnerSummary>("/admin/summary"),
    listServices: () => request<{ services: Service[] }>("/admin/services"),
    createService: (body: ServiceInput) =>
      request<{ service: Service }>("/admin/services", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    updateService: (id: string, body: ServiceInput) =>
      request<{ service: Service }>(`/admin/services/${id}`, {
        method: "PUT",
        body: JSON.stringify(body),
      }),
    listPartners: () => request<{ partners: PartnerRow[] }>("/admin/partners"),
    createPartner: (body: { name: string; city: string; address: string }) =>
      request<{ partner: Partner }>("/admin/partners", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    updatePartner: (id: string, body: { name: string; city: string; address: string }) =>
      request<{ partner: Partner }>(`/admin/partners/${id}`, {
        method: "PUT",
        body: JSON.stringify(body),
      }),
    addStaff: (partnerId: string, body: { name: string; email: string; password: string }) =>
      request<{ staff: { id: string; name: string; email: string } }>(
        `/admin/partners/${partnerId}/staff`,
        { method: "POST", body: JSON.stringify(body) }
      ),
    removeStaff: (partnerId: string, userId: string) =>
      request<{ ok: boolean }>(`/admin/partners/${partnerId}/staff/${userId}`, {
        method: "DELETE",
      }),
    listCustomers: (q?: string) =>
      request<{ customers: Customer[]; limit: number }>(
        `/admin/customers${q ? `?q=${encodeURIComponent(q)}` : ""}`
      ),
  },
};
