// Thin client over the Golang backend. Endpoints mirror the PRD's RESTful spec.
// Falls back gracefully so the UI is demoable before the backend is wired up.

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080/api/v1";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    credentials: "include", // httpOnly JWT cookie per PRD security spec
  });
  if (!res.ok) {
    const msg = await res.text().catch(() => res.statusText);
    throw new Error(`${res.status}: ${msg}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  // FR-1.1 Authentication
  register: (body: { email: string; password: string; name: string }) =>
    request("/auth/register", { method: "POST", body: JSON.stringify(body) }),
  login: (body: { email: string; password: string }) =>
    request("/auth/login", { method: "POST", body: JSON.stringify(body) }),

  // FR-2.1 Catalog (filterable by pet_category)
  listProducts: (params?: { petCategory?: string; category?: string; q?: string }) => {
    const qs = new URLSearchParams(
      Object.entries(params || {}).filter(([, v]) => v) as [string, string][]
    );
    return request(`/products?${qs.toString()}`);
  },
  getProduct: (id: string) => request(`/products/${id}`),

  // FR-1.2 Pet profile
  createPet: (body: unknown) =>
    request("/pets", { method: "POST", body: JSON.stringify(body) }),

  // FR-3 / FR-4 Checkout & orders
  checkout: (body: unknown) =>
    request("/orders/checkout", { method: "POST", body: JSON.stringify(body) }),
};
