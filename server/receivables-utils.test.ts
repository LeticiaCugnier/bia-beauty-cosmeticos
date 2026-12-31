import { describe, expect, it } from "vitest";
import { calculateReceivableTotals } from "./receivables-utils";

describe("receivables totals", () => {
  it("sums pending and overdue amounts", () => {
    const now = new Date("2026-09-01T12:00:00Z").getTime();
    const totals = calculateReceivableTotals([
      { total: 12500, dueAt: "2026-08-31T12:00:00Z" },
      { total: 8000, dueAt: "2026-09-05T12:00:00Z" },
      { total: 3000, dueAt: null },
    ], now);
    expect(totals).toEqual({ pending: 23500, overdue: 12500, count: 3 });
  });
});
