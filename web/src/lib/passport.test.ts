import { describe, expect, it } from "vitest";
import { dueState, formatDay, todayInJakarta } from "./types";

describe("Pet Passport dates", () => {
  it("reads today on the Jakarta calendar", () => {
    // 20:00 UTC on the 14th is already the 15th in Jakarta.
    expect(todayInJakarta(new Date("2026-12-14T20:00:00Z"))).toBe("2026-12-15");
  });

  it("grades a next dose as overdue, soon or ok", () => {
    const today = "2026-12-14";
    expect(dueState("", today)).toBeNull();
    expect(dueState("2026-12-13", today)).toBe("overdue");
    expect(dueState("2026-12-14", today)).toBe("soon");
    expect(dueState("2026-12-28", today)).toBe("soon");
    expect(dueState("2026-12-29", today)).toBe("ok");
  });

  it("formats a day without shifting it a day back", () => {
    expect(formatDay("2026-01-01")).toMatch(/^1 Jan/);
  });
});
