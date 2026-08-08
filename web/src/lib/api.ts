import { Product, User } from "./types";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080/api/v1";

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
    throw new ApiError(0, "Cannot reach the server. Check your connection.");
  }

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new ApiError(
      res.status,
      body?.error || res.statusText || "Something went wrong",
      body?.retryAfter
    );
  }

  // 204 and empty bodies would blow up res.json().
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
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
  createPet: (body: unknown) =>
    request("/pets", { method: "POST", body: JSON.stringify(body) }),

  // FR-3 / FR-4 Checkout & orders
  checkout: (body: unknown) =>
    request("/orders/checkout", { method: "POST", body: JSON.stringify(body) }),
};
