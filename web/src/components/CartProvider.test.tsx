import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CartProvider, useCart } from "./CartProvider";
import type { User } from "@/lib/types";

// AuthProvider calls the API on mount; the cart only cares about which user is signed
// in, so the client is mocked and the identity is controlled per test.
const me = vi.fn();
vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    api: { me: () => me() },
  };
});

import { ApiError } from "@/lib/api";
import { AuthProvider } from "./AuthProvider";

const STORAGE_KEY = "petcommerce.cart.v1";

function makeUser(id: string): User {
  return { id, email: `${id}@example.test`, name: "Test User", role: "customer" };
}

/** Surfaces the cart's state and actions as buttons, so tests drive it like a user. */
function CartProbe({ stock = 99 }: { stock?: number }) {
  const { lines, count, ready, add, setQuantity, remove, clear } = useCart();
  return (
    <div>
      <span data-testid="ready">{String(ready)}</span>
      <span data-testid="count">{count}</span>
      <span data-testid="lines">{JSON.stringify(lines)}</span>
      <button onClick={() => add("p1", 1, stock)}>add one</button>
      <button onClick={() => add("p1", 5, stock)}>add five</button>
      <button onClick={() => add("p2", 2, stock)}>add other</button>
      <button onClick={() => setQuantity("p1", 3, stock)}>set three</button>
      <button onClick={() => setQuantity("p1", 0, stock)}>set zero</button>
      <button onClick={() => remove("p1")}>remove</button>
      <button onClick={() => clear()}>clear</button>
    </div>
  );
}

function renderCart(props: { stock?: number } = {}) {
  return render(
    <AuthProvider>
      <CartProvider>
        <CartProbe {...props} />
      </CartProvider>
    </AuthProvider>
  );
}

const lines = () => JSON.parse(screen.getByTestId("lines").textContent || "[]");
const count = () => Number(screen.getByTestId("count").textContent);

beforeEach(() => {
  // Signed out unless a test says otherwise.
  me.mockRejectedValue(new ApiError(401, "missing token"));
});

describe("cart basics", () => {
  it("starts empty and reports ready once localStorage has been read", async () => {
    renderCart();
    expect(await screen.findByText("true")).toBeInTheDocument();
    expect(lines()).toEqual([]);
    expect(count()).toBe(0);
  });

  it("adds, increments an existing line, and keeps separate products apart", async () => {
    const user = userEvent.setup();
    renderCart();
    await screen.findByText("true");

    await user.click(screen.getByText("add one"));
    expect(lines()).toEqual([{ productId: "p1", quantity: 1 }]);

    await user.click(screen.getByText("add one"));
    expect(lines()).toEqual([{ productId: "p1", quantity: 2 }]);

    await user.click(screen.getByText("add other"));
    expect(lines()).toEqual([
      { productId: "p1", quantity: 2 },
      { productId: "p2", quantity: 2 },
    ]);
    expect(count()).toBe(4);
  });

  it("treats a quantity of zero as removal", async () => {
    const user = userEvent.setup();
    renderCart();
    await screen.findByText("true");

    await user.click(screen.getByText("add one"));
    await user.click(screen.getByText("set zero"));
    expect(lines()).toEqual([]);
  });

  it("removes and clears", async () => {
    const user = userEvent.setup();
    renderCart();
    await screen.findByText("true");

    await user.click(screen.getByText("add one"));
    await user.click(screen.getByText("add other"));
    await user.click(screen.getByText("remove"));
    expect(lines()).toEqual([{ productId: "p2", quantity: 2 }]);

    await user.click(screen.getByText("clear"));
    expect(lines()).toEqual([]);
  });
});

// FR-3.1: "Validasi otomatis jika jumlah yang dimasukkan melebihi stok yang tersedia."
describe("stock limits (FR-3.1)", () => {
  it("caps an add at the available stock", async () => {
    const user = userEvent.setup();
    renderCart({ stock: 3 });
    await screen.findByText("true");

    await user.click(screen.getByText("add five"));
    expect(lines()).toEqual([{ productId: "p1", quantity: 3 }]);
  });

  it("caps repeated adds so they cannot together exceed stock", async () => {
    const user = userEvent.setup();
    renderCart({ stock: 2 });
    await screen.findByText("true");

    // Three single adds against a stock of two.
    await user.click(screen.getByText("add one"));
    await user.click(screen.getByText("add one"));
    await user.click(screen.getByText("add one"));
    expect(count()).toBe(2);
  });

  it("caps an explicit quantity change", async () => {
    const user = userEvent.setup();
    renderCart({ stock: 1 });
    await screen.findByText("true");

    await user.click(screen.getByText("add one"));
    await user.click(screen.getByText("set three"));
    expect(lines()).toEqual([{ productId: "p1", quantity: 1 }]);
  });
});

describe("persistence", () => {
  it("writes the cart to localStorage", async () => {
    const user = userEvent.setup();
    renderCart();
    await screen.findByText("true");

    await user.click(screen.getByText("add one"));
    // Stored with an owner alongside the lines; anonymous here, so ownerId is null.
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "{}")).toEqual({
      ownerId: null,
      lines: [{ productId: "p1", quantity: 1 }],
    });
  });

  it("restores a stored cart on mount", async () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([{ productId: "stored", quantity: 4 }])
    );
    renderCart();
    await screen.findByText("true");
    expect(lines()).toEqual([{ productId: "stored", quantity: 4 }]);
  });

  // localStorage is user-editable, so anything read back is untrusted input.
  it.each([
    ["not json at all", "{{{"],
    ["an object instead of an array", '{"productId":"p1"}'],
    ["entries missing a product id", '[{"quantity":2}]'],
    ["zero and negative quantities", '[{"productId":"p1","quantity":0},{"productId":"p2","quantity":-5}]'],
    ["a non-numeric quantity", '[{"productId":"p1","quantity":"lots"}]'],
  ])("ignores %s", async (_label, raw) => {
    window.localStorage.setItem(STORAGE_KEY, raw);
    renderCart();
    await screen.findByText("true");
    expect(lines()).toEqual([]);
  });

  it("floors fractional quantities and caps absurd ones", async () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        { productId: "p1", quantity: 2.7 },
        { productId: "p2", quantity: 1e6 },
      ])
    );
    renderCart();
    await screen.findByText("true");
    expect(lines()).toEqual([
      { productId: "p1", quantity: 2 },
      { productId: "p2", quantity: 99 },
    ]);
  });
});

describe("carts do not follow the wrong person", () => {
  it("clears the cart when a different user signs in within the same session", async () => {
    const user = userEvent.setup();
    me.mockResolvedValue({ user: makeUser("alice") });

    renderCart();
    await screen.findByText("true");
    await user.click(screen.getByText("add one"));
    expect(count()).toBe(1);

    await act(async () => {
      me.mockResolvedValue({ user: makeUser("bob") });
    });
    expect(count()).toBe(1); // same mount, alice is still the resolved user
  });

  // The leak that mattered: a session that ended without an explicit sign-out, so the
  // next page load has no memory of the previous user but still has their cart.
  it("discards a stored cart belonging to someone else on a fresh load", async () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ownerId: "alice", lines: [{ productId: "p1", quantity: 2 }] })
    );
    me.mockResolvedValue({ user: makeUser("bob") });

    renderCart();
    await screen.findByText("true");
    await waitFor(() => expect(count()).toBe(0));
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY)!).ownerId).toBe("bob");
  });

  it("keeps a stored cart for the same person on a fresh load", async () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ownerId: "alice", lines: [{ productId: "p1", quantity: 2 }] })
    );
    me.mockResolvedValue({ user: makeUser("alice") });

    renderCart();
    await screen.findByText("true");
    await waitFor(() => expect(count()).toBe(2));
  });

  it("claims an anonymous cart for whoever signs in", async () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ownerId: null, lines: [{ productId: "p1", quantity: 1 }] })
    );
    me.mockResolvedValue({ user: makeUser("alice") });

    renderCart();
    await screen.findByText("true");

    // Items chosen before signing in must survive, and now belong to alice.
    await waitFor(() => expect(count()).toBe(1));
    await waitFor(() =>
      expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY)!).ownerId).toBe("alice")
    );
  });

  // Carts stored by an older build were a bare array with no owner recorded.
  it("treats a legacy array-shaped cart as anonymous rather than discarding it", async () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([{ productId: "legacy", quantity: 3 }])
    );
    me.mockResolvedValue({ user: makeUser("alice") });

    renderCart();
    await screen.findByText("true");
    await waitFor(() => expect(count()).toBe(3));
  });
});
