import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Product } from "@/lib/types";

const me = vi.fn();
vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return { ...actual, api: { me: () => me() } };
});

import { ApiError } from "@/lib/api";
import { AuthProvider } from "./AuthProvider";
import { CartProvider } from "./CartProvider";
import { AddToCart } from "./AddToCart";

// Signed out: a 401 from /auth/me is the ordinary "not signed in" answer.
beforeEach(() => {
  me.mockRejectedValue(new ApiError(401, "missing token"));
});

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: "p1",
    brand: "WhiskerFeast",
    name: "Salmon & Tuna Pâté",
    description: "Wet food for adult cats.",
    price: 78000,
    stock: 14,
    weightGrams: 1500,
    category: "food",
    petCategory: "cat",
    rating: 4.8,
    reviewCount: 421,
    ...overrides,
  };
}

function renderBuyBox(product: Product) {
  return render(
    <AuthProvider>
      <CartProvider>
        <AddToCart product={product} />
      </CartProvider>
    </AuthProvider>
  );
}

describe("product buy box (FR-3.1)", () => {
  it("shows the running total for the chosen quantity", async () => {
    const user = userEvent.setup();
    renderBuyBox(makeProduct());

    expect(await screen.findByText(/Tambah ke keranjang · Rp78\.000/)).toBeInTheDocument();
    await user.click(screen.getByLabelText("Tambah jumlah"));
    expect(screen.getByText(/Tambah ke keranjang · Rp156\.000/)).toBeInTheDocument();
  });

  it("will not let the quantity go below one", async () => {
    const user = userEvent.setup();
    renderBuyBox(makeProduct());
    await screen.findByText(/Tambah ke keranjang/);

    const decrease = screen.getByLabelText("Kurangi jumlah");
    expect(decrease).toBeDisabled();
    await user.click(decrease);
    expect(screen.getByText("1")).toBeInTheDocument();
  });

  it("stops the quantity at the available stock", async () => {
    const user = userEvent.setup();
    renderBuyBox(makeProduct({ stock: 2 }));
    await screen.findByText(/Tambah ke keranjang/);

    const increase = screen.getByLabelText("Tambah jumlah");
    await user.click(increase); // 2
    expect(increase).toBeDisabled();
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  // The headroom accounts for what is already in the cart, so two visits to the page
  // cannot together exceed stock.
  it("counts what is already in the cart against the limit", async () => {
    const user = userEvent.setup();
    renderBuyBox(makeProduct({ stock: 2 }));
    await screen.findByText(/Tambah ke keranjang/);

    await user.click(screen.getByText(/Tambah ke keranjang/));
    expect(await screen.findByText(/1 di keranjangmu/)).toBeInTheDocument();

    await user.click(screen.getByText(/Tambah ke keranjang/));
    expect(
      await screen.findByText(/Semua 2 stok sudah ada di keranjangmu/)
    ).toBeInTheDocument();
    expect(screen.getByText(/Tambah ke keranjang/)).toBeDisabled();
  });

  it("refuses to sell a product with no stock", async () => {
    renderBuyBox(makeProduct({ stock: 0 }));
    expect(await screen.findByText(/stok habis/i)).toBeInTheDocument();
    expect(screen.queryByText(/Tambah ke keranjang/)).not.toBeInTheDocument();
  });

  it("confirms the item was added and offers the cart", async () => {
    const user = userEvent.setup();
    renderBuyBox(makeProduct());
    await screen.findByText(/Tambah ke keranjang/);

    await user.click(screen.getByText(/Tambah ke keranjang/));
    expect(await screen.findByText(/Sudah masuk keranjang/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Lihat keranjang/ })).toHaveAttribute(
      "href",
      "/cart"
    );
  });

  it("reports the real stock figure", async () => {
    renderBuyBox(makeProduct({ stock: 7 }));
    expect(await screen.findByText(/Stok 7/)).toBeInTheDocument();
  });
});
