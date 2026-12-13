import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { OrderTimeline } from "./OrderTimeline";
import type { Order } from "@/lib/types";

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: "3f1b9c7e-5a42-4d18-9e6f-2c8ab0d71e35",
    userId: "u1",
    totalAmount: 96000,
    shippingCost: 18000,
    courier: "JNE REG",
    recipientName: "Andini P",
    phone: "+628123344556",
    addressLine: "Jl. Cipete Raya No. 14",
    city: "jakarta",
    status: "waiting_for_payment",
    createdAt: "2026-08-08T02:00:00Z",
    ...overrides,
  };
}

describe("order timeline (FR-4.2)", () => {
  it("shows only the steps this system can actually record", () => {
    render(<OrderTimeline order={makeOrder()} />);

    for (const step of ["Pesanan dibuat", "Pembayaran diterima", "Dikirim", "Diterima"]) {
      expect(screen.getByText(step)).toBeInTheDocument();
    }

    // The design also shows these two, but there is no warehouse integration and no
    // courier tracking feed — they would be steps that can never light up.
    expect(screen.queryByText(/dikemas/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/sedang diantar/i)).not.toBeInTheDocument();
  });

  it("marks unreached steps as not yet rather than inventing a time", () => {
    render(<OrderTimeline order={makeOrder()} />);
    // Only the order itself has happened, so three steps are outstanding.
    expect(screen.getAllByText("Belum")).toHaveLength(3);
  });

  it("renders a time for every transition that happened", () => {
    render(
      <OrderTimeline
        order={makeOrder({
          status: "completed",
          paidAt: "2026-08-08T02:42:00Z",
          shippedAt: "2026-08-08T05:18:00Z",
          completedAt: "2026-08-09T01:30:00Z",
        })}
      />
    );

    expect(screen.queryByText("Belum")).not.toBeInTheDocument();
    // Four distinct timestamps, one per step.
    const times = screen.getAllByText(/\d{1,2}[.:]\d{2}/);
    expect(times.length).toBeGreaterThanOrEqual(4);
  });

  it("puts the tracking number on the shipped step, and only once shipped", () => {
    const shipped = makeOrder({
      status: "shipped",
      paidAt: "2026-08-08T02:42:00Z",
      shippedAt: "2026-08-08T05:18:00Z",
      trackingNumber: "JNEREG24K821P9824",
    });
    render(<OrderTimeline order={shipped} />);
    expect(screen.getByText(/JNEREG24K821P9824/)).toBeInTheDocument();
    expect(screen.getByText(/JNE REG/)).toBeInTheDocument();
  });

  it("does not show a tracking number before there is one", () => {
    render(<OrderTimeline order={makeOrder({ paidAt: "2026-08-08T02:42:00Z" })} />);
    expect(screen.queryByText(/JNEREG/)).not.toBeInTheDocument();
  });

  // A cancelled order never had a payment or a delivery, so those steps would be
  // misleading rather than merely incomplete.
  it("collapses a cancelled order to placed and cancelled, and says stock was released", () => {
    render(
      <OrderTimeline
        order={makeOrder({
          status: "cancelled",
          cancelledAt: "2026-08-08T03:00:00Z",
        })}
      />
    );

    expect(screen.getByText("Pesanan dibuat")).toBeInTheDocument();
    expect(screen.getByText("Dibatalkan")).toBeInTheDocument();
    expect(screen.getByText(/stok yang ditahan sudah dilepas/i)).toBeInTheDocument();

    expect(screen.queryByText("Pembayaran diterima")).not.toBeInTheDocument();
    expect(screen.queryByText("Dikirim")).not.toBeInTheDocument();
    expect(screen.queryByText("Diterima")).not.toBeInTheDocument();
  });

  // A malformed timestamp from the API must not render "Invalid Date".
  it("ignores an unparseable timestamp", () => {
    render(<OrderTimeline order={makeOrder({ paidAt: "not-a-date" })} />);
    expect(screen.queryByText(/invalid date/i)).not.toBeInTheDocument();
  });
});
