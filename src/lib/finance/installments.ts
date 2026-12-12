// Cálculos da tela de Parcelamentos: compras parceladas nos cartões, parcelamentos com outras pessoas
// e "outros parcelamentos" (contas fixas com data de fim, como empréstimos e financiamentos).
import { billActiveIn, billPaidKey, cardCharges, chargedInstallments, cardSummary, dateIn, debtParcelIn, firstDueDate, startOfDay } from "./calc";
import { splitEqually } from "./splits";
import type { CreditCard, FinanceData, FixedBill, Transaction } from "./types";

const round2 = (n: number) => Math.round(n * 100) / 100;
const monthStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const sameMonth = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
const monthIndex = (d: Date) => d.getFullYear() * 12 + d.getMonth();

/** Compra parcelada num cartão. */
export type CardPlan = {
  kind: "card";
  id: string;
  tx: Transaction;
  card: CreditCard;
  total: number;
  /** Parcelas cujo vencimento já passou. */
  done: number;
  /** Parcela da próxima fatura (ex.: 3 de 10). */
  current: number;
  parcel: number;
  remaining: number;
  last: Date;
  finished: boolean;
  endsThisMonth: boolean;
};

/** Parcelamento com outra pessoa (guardado como conta fixa com `person`). */
export type DebtParcel = { n: number; month: Date; due: Date; paidKey?: string };
export type DebtPlan = {
  kind: "debt";
  id: string;
  bill: FixedBill;
  total: number;
  paidCount: number;
  /** Próxima parcela a pagar (null se quitado). */
  next: DebtParcel | null;
  parcels: DebtParcel[];
  parcel: number;
  remaining: number;
  last: Date;
  finished: boolean;
  endsThisMonth: boolean;
  late: boolean;
};

/** Conta fixa com data de fim (empréstimo, financiamento, carnê). */
export type OtherPlan = { kind: "other"; id: string; bill: FixedBill; monthsLeft: number; parcel: number; remaining: number; last: Date };

export function cardPlans(data: FinanceData, now: Date): CardPlan[] {
  const today = startOfDay(now);
  const out: CardPlan[] = [];
  for (const tx of data.transactions) {
    if (tx.kind !== "expense" || !tx.cardId || (tx.installments ?? 1) < 2) continue;
    const card = data.cards.find((c) => c.id === tx.cardId);
    if (!card) continue;
    // Parcelas canceladas por reembolso saem do plano.
    const total = chargedInstallments(data, tx);
    if (total < 1) continue;
    const first = firstDueDate(card, tx.date);
    const dues = Array.from({ length: total }, (_, k) => dateIn(first.getFullYear(), first.getMonth() + k, card.dueDay));
    const done = dues.filter((d) => d < today).length;
    const parcels = splitEqually(tx.amount, tx.installments!).slice(0, total);
    const last = dues[total - 1];
    const finished = done >= total;
    out.push({
      kind: "card",
      id: tx.id,
      tx,
      card,
      total,
      done,
      current: Math.min(done + 1, total),
      parcel: parcels[Math.min(done, total - 1)],
      remaining: round2(parcels.slice(done).reduce((s, p) => s + p, 0)),
      last,
      finished,
      endsThisMonth: !finished && sameMonth(last, now),
    });
  }
  return out;
}

export function debtPlans(data: FinanceData, now: Date): DebtPlan[] {
  const today = startOfDay(now);
  return data.fixedBills
    .filter((b) => b.person && b.startDate)
    .map((bill) => {
      const total = Math.max(1, bill.installments ?? 1);
      const parcels: DebtParcel[] = Array.from({ length: total }, (_, k) => {
        const month = new Date(bill.startDate!.getFullYear(), bill.startDate!.getMonth() + k, 1);
        return { n: k + 1, month, due: dateIn(month.getFullYear(), month.getMonth(), bill.dueDay), paidKey: billPaidKey(data, bill.id, month.getFullYear(), month.getMonth()) };
      });
      const paidCount = parcels.filter((p) => p.paidKey).length;
      const next = parcels.find((p) => !p.paidKey) ?? null;
      const last = parcels[total - 1].due;
      const finished = !next;
      return {
        kind: "debt" as const,
        id: bill.id,
        bill,
        total,
        paidCount,
        next,
        parcels,
        parcel: bill.amount,
        remaining: round2(bill.amount * (total - paidCount)),
        last,
        finished,
        endsThisMonth: !finished && sameMonth(last, now),
        late: parcels.some((p) => !p.paidKey && p.due < today),
      };
    });
}

export function otherPlans(data: FinanceData, now: Date): OtherPlan[] {
  const start = monthStart(now);
  return data.fixedBills
    .filter((b) => !b.person && b.endDate && !b.paused && monthStart(b.endDate) >= start)
    .map((bill) => {
      const end = monthStart(bill.endDate!);
      let monthsLeft = 0;
      for (let d = new Date(start); d <= end; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
        if (billActiveIn(bill, d.getFullYear(), d.getMonth()) && !billPaidKey(data, bill.id, d.getFullYear(), d.getMonth())) monthsLeft++;
      }
      return { kind: "other" as const, id: bill.id, bill, monthsLeft, parcel: bill.amount, remaining: round2(bill.amount * monthsLeft), last: dateIn(end.getFullYear(), end.getMonth(), bill.dueDay) };
    })
    .filter((p) => p.monthsLeft > 0);
}

/* ---------- Linha do tempo (próximos meses) ---------- */

export type TimelineItem = { label: string; detail: string; amount: number; group: string };
export type TimelineMonth = { month: Date; total: number; byGroup: Record<string, number>; items: TimelineItem[] };
export type TimelineGroup = { key: string; label: string };

/**
 * Quanto cada mês, de agora até a última parcela, já tem de parcelas.
 * Cartão: pelo vencimento da fatura. Pessoas e outros: pelo dia de pagamento.
 * Grupos: um por cartão, "pessoas" e "outros".
 */
export function installmentTimeline(data: FinanceData, now: Date): { months: TimelineMonth[]; groups: TimelineGroup[] } {
  const today = startOfDay(now);
  const start = monthStart(now);
  const items: (TimelineItem & { month: Date })[] = [];

  for (const c of cardCharges(data)) {
    if (c.total < 2 || c.due < today) continue;
    const card = data.cards.find((x) => x.id === c.cardId)!;
    items.push({ month: monthStart(c.due), group: `card:${card.id}`, label: c.tx.description, detail: `${c.n}/${c.total} · Cartão ${card.name}`, amount: c.amount });
  }
  for (const d of debtPlans(data, now)) {
    for (const p of d.parcels) {
      if (p.paidKey) continue;
      // Parcela atrasada continua "a pagar" no mês atual.
      const month = p.month < start ? start : p.month;
      items.push({ month, group: "pessoas", label: `${d.bill.name} · ${d.bill.person}`, detail: `${p.n}/${d.total}${p.month < start ? " · atrasada" : ""}`, amount: d.parcel });
    }
  }
  for (const o of otherPlans(data, now)) {
    const end = monthStart(o.bill.endDate!);
    for (let d = new Date(start); d <= end; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
      if (!billActiveIn(o.bill, d.getFullYear(), d.getMonth()) || billPaidKey(data, o.bill.id, d.getFullYear(), d.getMonth())) continue;
      items.push({ month: d, group: "outros", label: o.bill.name, detail: "Conta fixa com fim", amount: o.parcel });
    }
  }

  const lastIndex = Math.max(monthIndex(start), ...items.map((i) => monthIndex(i.month)));
  const months: TimelineMonth[] = [];
  for (let k = monthIndex(start); k <= lastIndex; k++) {
    const month = new Date(Math.floor(k / 12), k % 12, 1);
    const mine = items.filter((i) => monthIndex(i.month) === k);
    const byGroup: Record<string, number> = {};
    for (const i of mine) byGroup[i.group] = round2((byGroup[i.group] ?? 0) + i.amount);
    months.push({ month, total: round2(mine.reduce((s, i) => s + i.amount, 0)), byGroup, items: mine.map(({ month: _m, ...rest }) => (void _m, rest)) });
  }

  const used = new Set(items.map((i) => i.group));
  const groups: TimelineGroup[] = [
    ...data.cards.filter((c) => used.has(`card:${c.id}`)).map((c) => ({ key: `card:${c.id}`, label: `Cartão ${c.name}` })),
    ...(used.has("pessoas") ? [{ key: "pessoas", label: "Com outras pessoas" }] : []),
    ...(used.has("outros") ? [{ key: "outros", label: "Outros parcelamentos" }] : []),
  ];
  return { months, groups };
}

/* ---------- Simulador "Posso parcelar?" ---------- */

export function simulatePurchase(data: FinanceData, now: Date, cardId: string, amount: number, installments: number) {
  const card = data.cards.find((c) => c.id === cardId);
  if (!card || amount <= 0) return null;
  const tx: Transaction = { id: "simulacao", date: now, description: "Nova compra (simulação)", amount, kind: "expense", categoryId: "compras", cardId, installments: installments > 1 ? installments : undefined };
  const withTx: FinanceData = { ...data, transactions: [tx, ...data.transactions] };
  const before = cardSummary(data, card, now);
  const after = cardSummary(withTx, card, now);
  const parcel = splitEqually(amount, installments)[0];
  const first = firstDueDate(card, now);
  return {
    parcel,
    first,
    last: dateIn(first.getFullYear(), first.getMonth() + installments - 1, card.dueDay),
    availableBefore: before.available,
    availableAfter: after.available,
    fits: after.available >= 0,
    timeline: installmentTimeline(installments > 1 ? withTx : data, now),
    withTx,
  };
}

/** Renda fixa por mês (soma das entradas previstas). */
export const monthlyIncome = (data: FinanceData) => data.incomes.reduce((s, i) => s + i.amount, 0);

export { debtParcelIn };
