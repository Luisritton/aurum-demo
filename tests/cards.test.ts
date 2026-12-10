import { describe, expect, it } from "vitest";
import { cardBills, cardCharges, cardSummary, closingForDue, firstDueDate } from "@/lib/finance/calc";
import { cardPlans, simulatePurchase } from "@/lib/finance/installments";
import { buildSampleData } from "@/lib/finance/sample";
import type { CreditCard, FinanceData, Transaction } from "@/lib/finance/types";

const card = (changes: Partial<CreditCard> = {}): CreditCard => ({
  id: "card", name: "Card", bank: "outro", brand: "Visa", limit: 1000, closingDay: 18, dueDay: 25, payerAccountId: "acc", ...changes,
});
const purchase = (changes: Partial<Transaction> = {}): Transaction => ({
  id: "t1", date: new Date(2026, 11, 10), description: "Purchase", amount: 100, kind: "expense", categoryId: "compras", cardId: "card", ...changes,
});
const data = (transactions: Transaction[], c = card()): FinanceData => ({
  ...buildSampleData(new Date(2026, 11, 10)),
  cards: [c], transactions, payments: [], fixedBills: [], splits: [], settlements: [],
});
const ymd = (d: Date) => [d.getFullYear(), d.getMonth() + 1, d.getDate()];
const cents = (values: number[]) => values.reduce((s, v) => s + Math.round(v * 100), 0);

describe("statement dates", () => {
  it("puts a purchase made until the closing day in the current statement", () => {
    expect(ymd(firstDueDate(card(), new Date(2026, 11, 18)))).toEqual([2026, 12, 25]);
  });

  it("moves a purchase made after the closing day to the next statement", () => {
    expect(ymd(firstDueDate(card(), new Date(2026, 11, 19)))).toEqual([2027, 1, 25]);
  });

  it("handles cards that close in one month and are due in the next", () => {
    const c = card({ closingDay: 28, dueDay: 5 });
    const due = firstDueDate(c, new Date(2026, 11, 28));
    expect(ymd(due)).toEqual([2027, 1, 5]);
    expect(ymd(closingForDue(c, due))).toEqual([2026, 12, 28]);
  });

  it("uses the last day of short months", () => {
    expect(ymd(firstDueDate(card({ closingDay: 20, dueDay: 31 }), new Date(2027, 1, 10)))).toEqual([2027, 2, 28]);
  });
});

describe("installments", () => {
  it("adds up to the exact purchase amount, cents included", () => {
    const charges = cardCharges(data([purchase({ amount: 100, installments: 3 })]));
    expect(charges.map((c) => c.amount)).toEqual([33.34, 33.33, 33.33]);
    expect(cents(charges.map((c) => c.amount))).toBe(10000);
  });

  it("places one installment in each month", () => {
    const charges = cardCharges(data([purchase({ installments: 3 })]));
    expect(charges.map((c) => ymd(c.due))).toEqual([[2026, 12, 25], [2027, 1, 25], [2027, 2, 25]]);
  });

  it("counts only what is still owed as remaining", () => {
    const [plan] = cardPlans(data([purchase({ installments: 3 })]), new Date(2027, 0, 10));
    expect(plan).toMatchObject({ done: 1, current: 2, parcel: 33.33, remaining: 66.66 });
  });

  it("says when a simulated purchase does not fit the limit", () => {
    const d = data([purchase({ amount: 900 })]);
    const now = new Date(2026, 11, 10);
    expect(simulatePurchase(d, now, "card", 100, 2)?.fits).toBe(true);
    expect(simulatePurchase(d, now, "card", 101, 2)?.fits).toBe(false);
  });
});

describe("statements", () => {
  const withPayment = (amount: number): FinanceData => {
    const d = data([purchase()]);
    return { ...d, payments: [{ id: "p1", cardId: "card", due: new Date(2026, 11, 25).getTime(), amount, accountId: "acc", date: new Date(2026, 11, 20) }] };
  };
  const status = (d: FinanceData, now: Date) => cardBills(d, d.cards[0], now).find((b) => b.amount > 0)!.status;

  it("goes from open to closed to overdue", () => {
    const d = data([purchase()]);
    expect(status(d, new Date(2026, 11, 18))).toBe("aberta");
    expect(status(d, new Date(2026, 11, 19))).toBe("fechada");
    expect(status(d, new Date(2026, 11, 26))).toBe("vencida");
  });

  it("recognizes partial and full payments", () => {
    expect(status(withPayment(40), new Date(2026, 11, 22))).toBe("parcial");
    expect(status(withPayment(100), new Date(2026, 11, 22))).toBe("paga");
  });

  it("uses the limit for every unpaid installment", () => {
    const d = data([purchase({ amount: 600, installments: 6 })]);
    expect(cardSummary(d, d.cards[0], new Date(2026, 11, 10))).toMatchObject({ used: 600, available: 400 });
  });
});
