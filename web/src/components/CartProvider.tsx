"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAuth } from "./AuthProvider";

/**
 * Cart state (FR-3.1).
 *
 * Lives in localStorage rather than the database, because the PRD's schema has no
 * cart table and §5A designates /cart as a client-rendered page. The trade-off is
 * that a cart does not follow the user between devices; moving it server-side means
 * a cart_items table and four endpoints.
 *
 * Only product ids and quantities are stored — never names or prices. A cached price
 * in localStorage would go stale and the user would see a total that differs from
 * what the server charges (the backend prices every line from the product row at
 * checkout). The cart page therefore reads current product data from the API.
 */
export interface CartLine {
  productId: string;
  quantity: number;
}

const STORAGE_KEY = "petcommerce.cart.v1";
const MAX_PER_LINE = 99;

interface CartState {
  lines: CartLine[];
  /** Total units across all lines, for the header badge. */
  count: number;
  /** False until localStorage has been read; guards against a hydration mismatch. */
  ready: boolean;
  add: (productId: string, quantity?: number, max?: number) => void;
  setQuantity: (productId: string, quantity: number, max?: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
}

const CartContext = createContext<CartState | null>(null);

function readStored(): CartLine[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Anything in localStorage is user-editable, so validate rather than trust.
    return parsed
      .filter(
        (l): l is CartLine =>
          !!l &&
          typeof l.productId === "string" &&
          l.productId.length > 0 &&
          Number.isFinite(l.quantity) &&
          l.quantity > 0
      )
      .map((l) => ({
        productId: l.productId,
        quantity: Math.min(Math.floor(l.quantity), MAX_PER_LINE),
      }));
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { user, status } = useAuth();
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setLines(readStored());
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
    } catch {
      // Private browsing or a full quota. The cart still works for this page view.
    }
  }, [lines, ready]);

  // Whoever signs in next on this browser must not inherit the previous person's
  // cart. Only a change *away from* a signed-in user clears it, so items added
  // before signing in still carry into the session.
  const lastUserId = useRef<string | null>(null);
  useEffect(() => {
    if (status === "loading") return;
    const current = user?.id ?? null;
    if (lastUserId.current && lastUserId.current !== current) {
      setLines([]);
    }
    lastUserId.current = current;
  }, [user, status]);

  const clampTo = (max?: number) =>
    Math.min(max ?? MAX_PER_LINE, MAX_PER_LINE);

  const add = useCallback((productId: string, quantity = 1, max?: number) => {
    setLines((prev) => {
      const limit = clampTo(max);
      const existing = prev.find((l) => l.productId === productId);
      if (!existing) {
        return [...prev, { productId, quantity: Math.min(quantity, limit) }];
      }
      return prev.map((l) =>
        l.productId === productId
          ? { ...l, quantity: Math.min(l.quantity + quantity, limit) }
          : l
      );
    });
  }, []);

  const setQuantity = useCallback(
    (productId: string, quantity: number, max?: number) => {
      setLines((prev) => {
        if (quantity <= 0) return prev.filter((l) => l.productId !== productId);
        const limit = clampTo(max);
        return prev.map((l) =>
          l.productId === productId
            ? { ...l, quantity: Math.min(Math.floor(quantity), limit) }
            : l
        );
      });
    },
    []
  );

  const remove = useCallback((productId: string) => {
    setLines((prev) => prev.filter((l) => l.productId !== productId));
  }, []);

  const clear = useCallback(() => setLines([]), []);

  const count = useMemo(
    () => lines.reduce((sum, l) => sum + l.quantity, 0),
    [lines]
  );

  return (
    <CartContext.Provider
      value={{ lines, count, ready, add, setQuantity, remove, clear }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartState {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}
