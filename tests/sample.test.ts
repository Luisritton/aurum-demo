import { describe, expect, it } from "vitest";
import { cardBills } from "@/lib/finance/calc";
import { buildSampleData } from "@/lib/finance/sample";

// The demo data is generated from today's date, so it must work on any day a visitor opens it.
describe("buildSampleData", () => {
  for (const [label, now] of [
    ["the first day of the year", new Date(2027, 0, 1, 9)],
    ["a leap day", new Date(2028, 1, 29, 9)],
    ["the last day of the year", new Date(2026, 11, 31, 22)],
  ] as const) {
    it(`has no overdue statement on ${label}`, () => {
      const data = buildSampleData(now);
      const overdue = data.cards.flatMap((c) => cardBills(data, c, now)).filter((b) => b.status === "vencida");
      expect(overdue).toEqual([]);
      expect(data.transactions.length).toBeGreaterThan(50);
    });
  }
});
