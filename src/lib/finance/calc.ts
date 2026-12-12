// Cálculos do app. Funções puras: recebem os dados e a data de hoje.
import { CATEGORIES, type CategoryId } from "@/lib/categories";
import type { CreditCard, FinanceData, FixedBill, Transaction } from "./types";
import { myShareOf, owedToPeople, shareFactors, splitEqually } from "./splits";

const DAY = 86_400_000;
export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const daysUntil = (from: Date, to: Date) => Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY);
const sameMonth = (d: Date, y: number, m: number) => d.getFullYear() === y && d.getMonth() === m;
const daysInMonth = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
/** Data num dia do mês, sem passar do último dia (ex.: dia 31 em fevereiro vira 28/29). */
export const dateIn = (y: number, m: number, day: number) => new Date(y, m, Math.min(day, daysInMonth(y, m)));
const round2 = (n: number) => Math.round(n * 100) / 100;
const sum = (xs: { amount: number }[]) => xs.reduce((s, x) => s + x.amount, 0);

export const activeCards = (data: FinanceData) => data.cards.filter((c) => !c.archived);
export const activeAccounts = (data: FinanceData) => data.accounts.filter((a) => !a.archived);

/* ---------- Cartões e faturas ---------- */

/** Vencimento da fatura onde cai uma compra feita na data informada. */
export function firstDueDate(card: CreditCard, purchase: Date) {
  const closesThisMonth = purchase.getDate() <= card.closingDay;
  const closingMonth = purchase.getMonth() + (closesThisMonth ? 0 : 1);
  const dueMonth = closingMonth + (card.dueDay <= card.closingDay ? 1 : 0);
  return dateIn(purchase.getFullYear(), dueMonth, card.dueDay);
}

/** Data de fechamento da fatura que vence na data informada. */
export function closingForDue(card: CreditCard, due: Date) {
  const closingMonth = due.getMonth() - (card.dueDay <= card.closingDay ? 1 : 0);
  return dateIn(due.getFullYear(), closingMonth, card.closingDay);
}

export type CardCharge = { tx: Transaction; cardId: string; due: Date; amount: number; n: number; total: number };

/* ---------- Reembolsos ---------- */

export const refundsOf = (data: FinanceData, txId: string) => data.transactions.filter((t) => t.kind === "refund" && t.refundOf === txId);
/** Quanto de uma compra já foi reembolsado (créditos + parcelas canceladas). */
export const refundedAmount = (data: FinanceData, txId: string, exceptId?: string) =>
  round2(sum(refundsOf(data, txId).filter((r) => r.id !== exceptId)));
/** Parcelas canceladas por reembolso: a partir de qual parcela (Infinity = nenhuma). */
export function cancelledFrom(data: FinanceData, txId: string) {
  let from = Infinity;
  for (const r of refundsOf(data, txId)) if (r.cancelFrom && r.cancelFrom < from) from = r.cancelFrom;
  return from;
}
/** Quantas parcelas de fato cobradas (descontando as canceladas por reembolso). */
export const chargedInstallments = (data: FinanceData, tx: Transaction) => Math.min(tx.installments ?? 1, cancelledFrom(data, tx.id) - 1);
/** Reembolso que vira crédito (na fatura ou no saldo). O que cancela parcelas não vira crédito. */
export const isCreditRefund = (t: Transaction) => t.kind === "refund" && !t.cancelFrom;

/** Abre cada compra no cartão nas cobranças de cada fatura (parcelas mês a mês). Reembolso entra negativo na fatura aberta. */
export function cardCharges(data: FinanceData): CardCharge[] {
  const out: CardCharge[] = [];
  for (const tx of data.transactions) {
    if (!tx.cardId || (tx.kind !== "expense" && !isCreditRefund(tx))) continue;
    const card = data.cards.find((c) => c.id === tx.cardId);
    if (!card) continue;
    const first = firstDueDate(card, tx.date);
    if (tx.kind === "refund") {
      out.push({ tx, cardId: card.id, due: first, amount: -tx.amount, n: 1, total: 1 });
      continue;
    }
    const total = tx.installments ?? 1;
    const parcels = splitEqually(tx.amount, total); // os centavos que sobram vão para as primeiras parcelas
    const upTo = chargedInstallments(data, tx);
    for (let k = 0; k < upTo; k++) {
      out.push({
        tx,
        cardId: card.id,
        due: dateIn(first.getFullYear(), first.getMonth() + k, card.dueDay),
        amount: parcels[k],
        n: k + 1,
        total,
      });
    }
  }
  return out;
}

export type BillStatus = "aberta" | "fechada" | "paga" | "parcial" | "vencida";

export type Bill = {
  cardId: string;
  due: Date;
  closing: Date;
  amount: number;
  paid: number;
  remaining: number;
  status: BillStatus;
  charges: CardCharge[];
  /** Crédito de reembolso que sobrou da fatura anterior e foi descontado desta. */
  carriedCredit: number;
};

export const BILL_STATUS_LABEL: Record<BillStatus, string> = {
  aberta: "Aberta",
  fechada: "Fechada",
  paga: "Paga",
  parcial: "Paga parcialmente",
  vencida: "Vencida",
};

/** Todas as faturas de um cartão (passadas, atual e futuras com parcelas), da mais antiga para a mais nova. */
export function cardBills(data: FinanceData, card: CreditCard, now: Date, charges = cardCharges(data)): Bill[] {
  const today = startOfDay(now);
  const mine = charges.filter((c) => c.cardId === card.id);
  const dues = new Set(mine.map((c) => startOfDay(c.due).getTime()));
  // A fatura aberta agora sempre aparece, mesmo sem compras.
  dues.add(startOfDay(firstDueDate(card, now)).getTime());
  // Crédito de reembolso maior que a fatura: a sobra passa para a fatura seguinte (que aparece mesmo sem compras).
  const sorted = [...dues].sort((a, b) => a - b);
  const carriedIn = new Map<number, number>();
  let carry = 0;
  let extra = false;
  for (let i = 0; i < sorted.length; i++) {
    const t = sorted[i];
    if (carry) carriedIn.set(t, carry);
    const raw = round2(sum(mine.filter((c) => startOfDay(c.due).getTime() === t)) + carry);
    carry = raw < 0 ? raw : 0;
    // Sobrou crédito depois da última fatura: mostra uma fatura seguinte (só uma) com esse crédito.
    if (carry && i === sorted.length - 1 && !extra) {
      extra = true;
      const d = new Date(t);
      sorted.push(dateIn(d.getFullYear(), d.getMonth() + 1, card.dueDay).getTime());
    }
  }
  return sorted
    .map((t) => {
      const due = new Date(t);
      const closing = closingForDue(card, due);
      const items = mine.filter((c) => startOfDay(c.due).getTime() === t).sort((a, b) => b.tx.date.getTime() - a.tx.date.getTime());
      const credit = carriedIn.get(t) ?? 0;
      const amount = Math.max(0, round2(sum(items) + credit));
      const paid = round2(sum(data.payments.filter((p) => p.cardId === card.id && p.due === t)));
      const remaining = Math.max(0, round2(amount - paid));
      let status: BillStatus;
      if (amount > 0 && remaining <= 0) status = "paga";
      else if (today <= closing) status = "aberta";
      else if (today > due && remaining > 0) status = "vencida";
      else if (paid > 0) status = "parcial";
      else if (amount === 0) status = "paga";
      else status = "fechada";
      return { cardId: card.id, due, closing, amount, paid, remaining, status, charges: items, carriedCredit: -credit };
    });
}

export type CardSummary = {
  card: CreditCard;
  used: number;
  available: number;
  usedPct: number;
  nextClosing: Date;
  daysToClosing: number;
  /** Próxima fatura a pagar (a mais antiga que ainda tem valor em aberto). */
  nextBill: { due: Date; amount: number; closed: boolean; daysToDue: number; status: BillStatus };
  /** Fatura que está aberta agora (recebendo compras). */
  openBill: { due: Date; amount: number };
  overdue: Bill[];
  bestDay: number;
  recent: Transaction[];
};

export function cardSummary(data: FinanceData, card: CreditCard, now: Date, charges = cardCharges(data)): CardSummary {
  const today = startOfDay(now);
  const bills = cardBills(data, card, now, charges);
  // Limite usado = tudo o que ainda não foi pago (inclui parcelas futuras).
  const used = round2(bills.reduce((s, b) => s + b.remaining, 0));
  const closingThisMonth = dateIn(now.getFullYear(), now.getMonth(), card.closingDay);
  const nextClosing = today <= closingThisMonth ? closingThisMonth : dateIn(now.getFullYear(), now.getMonth() + 1, card.closingDay);
  const openDue = startOfDay(firstDueDate(card, now)).getTime();
  const open = bills.find((b) => b.due.getTime() === openDue)!;
  const next = bills.find((b) => b.remaining > 0 && b.due.getTime() <= openDue) ?? open;
  return {
    card,
    used,
    available: card.limit - used,
    usedPct: Math.min(100, (used / card.limit) * 100),
    nextClosing,
    daysToClosing: daysUntil(now, nextClosing),
    nextBill: {
      due: next.due,
      amount: next.remaining > 0 ? next.remaining : next.amount,
      closed: next.status !== "aberta",
      daysToDue: daysUntil(now, next.due),
      status: next.status,
    },
    openBill: { due: open.due, amount: open.amount },
    overdue: bills.filter((b) => b.status === "vencida"),
    bestDay: (card.closingDay % 31) + 1,
    recent: data.transactions.filter((t) => t.cardId === card.id && t.kind === "expense" && t.categoryId !== "anterior").slice(0, 5),
  };
}

export function cardSummaries(data: FinanceData, now: Date): CardSummary[] {
  const charges = cardCharges(data);
  return activeCards(data).map((card) => cardSummary(data, card, now, charges));
}

/* ---------- Entradas previstas (salário) ---------- */

/** Chave da entrada recebida num mês, ou undefined se ainda não foi marcada como recebida. */
export function incomeReceivedKey(data: FinanceData, incomeId: string, y: number, m: number) {
  const d = new Date(y, m, 1);
  return data.paidBills.find((k) => k.startsWith(`income:${incomeId}:${d.getFullYear()}-${d.getMonth()}:`));
}

/** Entrada prevista que ainda conta como "vai cair": não recebida e com data de hoje em diante (ou atrasada até 7 dias). */
function incomePending(data: FinanceData, incomeId: string, date: Date, today: Date) {
  if (incomeReceivedKey(data, incomeId, date.getFullYear(), date.getMonth())) return false;
  return date.getTime() >= today.getTime() - 7 * DAY;
}

/* ---------- Chaves de "Marcar como paga" ---------- */

/** Chave de uma conta fixa num mês. Ao pagar, vira "bill:<conta>:<ano-mês>:<lançamento>". */
export const billKey = (billId: string, due: Date) => `bill:${billId}:${due.getFullYear()}-${due.getMonth()}`;

/* ---------- Contas fixas ---------- */

/** A conta fixa vale neste mês? (não pausada, não encerrada e já cadastrada) */
export function billActiveIn(b: FixedBill, y: number, m: number) {
  if (b.paused) return false;
  const month = new Date(y, m, 1);
  if (b.endDate && month > new Date(b.endDate.getFullYear(), b.endDate.getMonth(), 1)) return false;
  // Parcelamento com pessoa começa no mês da 1ª parcela; as demais contas, no mês do cadastro.
  const start = b.startDate ?? b.createdAt;
  if (start && month < new Date(start.getFullYear(), start.getMonth(), 1)) return false;
  return true;
}

/** Número da parcela (1, 2, …) de um parcelamento com pessoa num mês. */
export const debtParcelIn = (b: FixedBill, y: number, m: number) =>
  b.startDate ? (y - b.startDate.getFullYear()) * 12 + (m - b.startDate.getMonth()) + 1 : 0;

/** Nome de exibição: "Videogame · Otávio" para parcelamentos com pessoa. */
export const fixedBillLabel = (b: FixedBill) => (b.person ? `${b.name} · ${b.person}` : b.name);

/** Chave de pagamento da conta fixa naquele mês (ou undefined se ainda não foi paga/lançada). */
export function billPaidKey(data: FinanceData, billId: string, y: number, m: number) {
  const base = billKey(billId, new Date(y, m, 1));
  return data.paidBills.find((k) => k === base || k.startsWith(`${base}:`));
}

export type FixedBillStatus = "paga" | "a-vencer" | "hoje" | "vencida" | "pausada" | "encerrada" | "cartao-auto";

export type FixedBillMonth = {
  bill: FixedBill;
  due: Date;
  status: FixedBillStatus;
  /** Valor que vale no mês: o real (se já paga) ou o fixo/estimado. */
  amount: number;
  paidKey?: string;
  paidTx?: Transaction;
  daysLeft: number;
};

/** Situação de cada conta fixa num mês. */
export function fixedBillsMonth(data: FinanceData, now: Date, y: number, m: number): FixedBillMonth[] {
  const today = startOfDay(now);
  return data.fixedBills.map((bill) => {
    const due = dateIn(y, m, bill.dueDay);
    const paidKey = billPaidKey(data, bill.id, y, m);
    const txId = paidKey?.split(":").pop();
    const paidTx = txId ? data.transactions.find((t) => t.id === txId) : undefined;
    const daysLeft = daysUntil(now, due);
    let status: FixedBillStatus;
    if (bill.paused) status = "pausada";
    else if (!billActiveIn(bill, y, m)) status = "encerrada";
    else if (paidKey) status = "paga";
    else if (bill.cardId && bill.autoLaunch !== false) status = "cartao-auto";
    else if (due < today) status = "vencida";
    else if (daysLeft === 0) status = "hoje";
    else status = "a-vencer";
    return { bill, due, status, amount: paidTx?.amount ?? bill.amount, paidKey, paidTx, daysLeft };
  });
}

/**
 * Assinaturas no cartão com lançamento automático que já deveriam estar na fatura deste mês
 * (vencimento até hoje, cadastradas antes do vencimento e ainda não lançadas).
 */
export function autoLaunchDue(data: FinanceData, now: Date): FixedBill[] {
  const y = now.getFullYear();
  const m = now.getMonth();
  const today = startOfDay(now);
  return data.fixedBills.filter((b) => {
    if (!b.cardId || b.autoLaunch === false || !billActiveIn(b, y, m)) return false;
    if (!data.cards.some((c) => c.id === b.cardId && !c.archived)) return false;
    const due = dateIn(y, m, b.dueDay);
    if (due > today) return false;
    if (b.createdAt && startOfDay(b.createdAt) > due) return false;
    return !billPaidKey(data, b.id, y, m);
  });
}
/** Chave da fatura de um cartão com um vencimento. */
export const cardBillKey = (cardId: string, due: Date) => `card:${cardId}:${startOfDay(due).getTime()}`;

/* ---------- Gastos do mês ---------- */

export type SpendEntry = { tx: Transaction; date: Date; amount: number; n?: number; total?: number };

/**
 * Gastos que pertencem a um mês. Compra parcelada conta só a parcela de cada mês
 * (a partir do mês da compra), para não inflar o mês em que foi feita.
 */
export function monthSpending(data: FinanceData, y: number, m: number, opts?: { full?: boolean }): SpendEntry[] {
  const out: SpendEntry[] = [];
  // Gasto dividido: só a sua parte conta (o resto é "a receber"). full: valor cheio, como saiu da conta/cartão.
  const factors = opts?.full ? new Map<string, number>() : shareFactors(data);
  for (const tx of data.transactions) {
    if (tx.categoryId === "anterior") continue;
    // Reembolso: desconta do gasto da categoria no mês em que caiu (na proporção da sua parte, se a compra foi dividida).
    if (isCreditRefund(tx)) {
      if (opts?.full || !sameMonth(tx.date, y, m)) continue;
      const f = tx.refundOf ? (factors.get(tx.refundOf) ?? 1) : 1;
      if (f > 0) out.push({ tx, date: tx.date, amount: -round2(tx.amount * f) });
      continue;
    }
    if (tx.kind !== "expense") continue;
    const f = factors.get(tx.id) ?? 1;
    if (f === 0) continue;
    const total = tx.installments ?? 1;
    if (total === 1) {
      if (sameMonth(tx.date, y, m)) out.push({ tx, date: tx.date, amount: round2(tx.amount * f) });
      continue;
    }
    const k = (y - tx.date.getFullYear()) * 12 + (m - tx.date.getMonth());
    if (k >= 0 && k < chargedInstallments(data, tx)) {
      const date = k === 0 ? tx.date : dateIn(y, m, tx.date.getDate());
      out.push({ tx, date, amount: round2((tx.amount * f) / total), n: k + 1, total });
    }
  }
  // Quando outra pessoa pagou, a sua parte também é gasto seu (no dia da divisão).
  for (const sp of opts?.full ? [] : (data.splits ?? [])) {
    const mine = myShareOf(sp);
    if (sp.payerId === null || mine <= 0 || !sameMonth(sp.date, y, m)) continue;
    const tx: Transaction = { id: `split:${sp.id}`, date: sp.date, description: sp.description, amount: mine, kind: "expense", categoryId: sp.categoryId };
    out.push({ tx, date: sp.date, amount: mine });
  }
  return out.sort((a, b) => b.date.getTime() - a.date.getTime());
}

const isVariable = (e: SpendEntry) => !e.total && !["contas", "assinaturas"].includes(e.tx.categoryId);

export type MonthOverview = {
  isCurrent: boolean;
  accountsTotal: number;
  pendingIncome: number;
  pendingBills: number;
  cardBillsDue: number;
  /** Quanto você deve a outras pessoas (Dividir gastos). */
  owedPeople: number;
  available: number;
  /** Renda do mês = soma dos salários/entradas fixas cadastrados (não muda se um mês cair menos). */
  incomeMonth: number;
  /** Quanto das entradas fixas foi confirmado no "Recebi" neste mês (null se nada foi confirmado ainda). */
  receivedFixed: number | null;
  spentMonth: number;
  spentPctOfIncome: number;
  dailyPace: number;
  daysLeft: number;
  forecast: number;
  /** Variação dos gastos contra o mesmo período do mês passado (%). */
  vsLastMonth: number | null;
};

export function monthOverview(data: FinanceData, now: Date, y: number, m: number): MonthOverview {
  const isCurrent = sameMonth(now, y, m);
  const today = startOfDay(now);
  const accountsTotal = activeAccounts(data).reduce((s, a) => s + a.balance, 0);
  const pendingIncome = isCurrent
    ? data.incomes.filter((i) => incomePending(data, i.id, dateIn(y, m, i.day), today)).reduce((s, i) => s + i.amount, 0)
    : 0;
  const pendingBills = isCurrent
    ? data.fixedBills.filter((b) => !b.cardId && billActiveIn(b, y, m) && !billPaidKey(data, b.id, y, m)).reduce((s, b) => s + b.amount, 0)
    : 0;
  // Faturas deste mês ainda em aberto (inclui as vencidas e não pagas).
  const charges = cardCharges(data);
  const cardBillsDue = isCurrent
    ? data.cards.flatMap((c) => cardBills(data, c, now, charges)).filter((b) => sameMonth(b.due, y, m)).reduce((s, b) => s + b.remaining, 0)
    : 0;

  const spending = monthSpending(data, y, m);
  const spentMonth = sum(spending);
  const incomeMonth = data.incomes.reduce((s, i) => s + i.amount, 0);
  // Valores reais confirmados no "Recebi" para as entradas fixas deste mês.
  const receivedTx = data.incomes
    .map((i) => incomeReceivedKey(data, i.id, y, m)?.split(":").pop())
    .map((id) => data.transactions.find((t) => t.id === id))
    .filter((t): t is Transaction => !!t);
  const receivedFixed = receivedTx.length ? receivedTx.reduce((s, t) => s + t.amount, 0) : null;

  const dayNow = isCurrent ? now.getDate() : daysInMonth(y, m);
  const dailyPace = sum(spending.filter(isVariable)) / Math.max(1, dayNow);
  const daysLeft = isCurrent ? daysInMonth(y, m) - now.getDate() : 0;
  const owedPeople = isCurrent ? owedToPeople(data, now) : 0;
  const available = accountsTotal + pendingIncome - pendingBills - cardBillsDue - owedPeople;

  const prevTotal = sum(monthSpending(data, y, m - 1).filter((e) => e.date.getDate() <= dayNow));

  return {
    isCurrent,
    accountsTotal,
    pendingIncome,
    pendingBills,
    cardBillsDue,
    owedPeople,
    available,
    incomeMonth,
    receivedFixed,
    spentMonth,
    spentPctOfIncome: incomeMonth > 0 ? Math.min(100, (spentMonth / incomeMonth) * 100) : 0,
    dailyPace,
    daysLeft,
    forecast: available - dailyPace * daysLeft,
    vsLastMonth: prevTotal > 0 ? ((spentMonth - prevTotal) / prevTotal) * 100 : null,
  };
}

/* ---------- Categorias ---------- */

export type CategoryTotal = { id: CategoryId; total: number; pct: number; prev: number; entries: SpendEntry[] };

export function categoryTotals(data: FinanceData, now: Date, y: number, m: number): CategoryTotal[] {
  const entries = monthSpending(data, y, m);
  const total = sum(entries) || 1;
  const cutoff = sameMonth(now, y, m) ? now.getDate() : 31;
  const prevEntries = monthSpending(data, y, m - 1).filter((e) => e.date.getDate() <= cutoff);
  return CATEGORIES.map((c) => {
    const mine = entries.filter((e) => e.tx.categoryId === c.id);
    const t = sum(mine);
    return { id: c.id, total: t, pct: (t / total) * 100, prev: sum(prevEntries.filter((e) => e.tx.categoryId === c.id)), entries: mine };
  }).filter((c) => c.total > 0);
}

/* ---------- Calendário ---------- */

export type CalendarEvent = {
  type: "due" | "closing" | "bill" | "income";
  label: string;
  amount?: number;
  bank?: string;
  color?: string;
};

export type CalendarDay = { date: Date; spent: number; entries: SpendEntry[]; events: CalendarEvent[] };

export function calendarMonth(data: FinanceData, now: Date, y: number, m: number): CalendarDay[] {
  const spending = monthSpending(data, y, m);
  const charges = cardCharges(data);
  const cards = activeCards(data);
  const bills = new Map(cards.map((c) => [c.id, cardBills(data, c, now, charges)]));
  return Array.from({ length: daysInMonth(y, m) }, (_, i) => {
    const day = i + 1;
    const date = new Date(y, m, day);
    const entries = spending.filter((e) => e.date.getDate() === day);
    const events: CalendarEvent[] = [];
    for (const card of cards) {
      const mine = bills.get(card.id)!;
      if (dateIn(y, m, card.dueDay).getDate() === day) {
        const bill = mine.find((b) => sameMonth(b.due, y, m));
        events.push({ type: "due", label: `Vence fatura ${card.name}`, amount: bill?.amount ?? 0, bank: card.bank, color: card.color });
      }
      if (dateIn(y, m, card.closingDay).getDate() === day) {
        const bill = mine.find((b) => sameMonth(b.closing, y, m));
        events.push({ type: "closing", label: `Fecha fatura ${card.name}`, bank: card.bank, color: card.color, amount: bill?.amount });
      }
    }
    for (const b of data.fixedBills)
      if (billActiveIn(b, y, m) && dateIn(y, m, b.dueDay).getDate() === day) events.push({ type: "bill", label: b.person ? `${fixedBillLabel(b)} (${debtParcelIn(b, y, m)}/${b.installments})` : b.name, amount: b.amount });
    for (const inc of data.incomes) if (dateIn(y, m, inc.day).getDate() === day) events.push({ type: "income", label: inc.name, amount: inc.amount });
    return { date, spent: sum(entries), entries, events };
  });
}

/* ---------- Próximos 7 dias ---------- */

export type Upcoming = {
  /** Identifica o item para "Marcar como paga". */
  key: string;
  date: Date;
  daysLeft: number;
  label: string;
  detail: string;
  amount: number;
  kind: "card" | "bill" | "income";
  bank?: string;
  color?: string;
  paid: boolean;
  /** Conta de onde sai (ou entra) o dinheiro. */
  accountId: string;
  accountName: string;
  cardId?: string;
  billId?: string;
  incomeId?: string;
};

export function upcomingWeek(data: FinanceData, now: Date): Upcoming[] {
  const today = startOfDay(now);
  const limit = new Date(today.getTime() + 7 * DAY);
  const out: Upcoming[] = [];
  const inRange = (d: Date) => d >= today && d <= limit;
  const accName = (id: string) => data.accounts.find((a) => a.id === id)?.name ?? "";
  const charges = cardCharges(data);

  for (const card of activeCards(data)) {
    for (const b of cardBills(data, card, now, charges)) {
      if (!inRange(b.due) || b.amount <= 0 || b.status === "aberta") continue;
      out.push({
        key: cardBillKey(card.id, b.due),
        date: b.due,
        daysLeft: daysUntil(now, b.due),
        label: `Fatura ${card.name}`,
        detail: BILL_STATUS_LABEL[b.status],
        amount: b.status === "paga" ? b.amount : b.remaining,
        kind: "card",
        bank: card.bank,
        color: card.color,
        paid: b.status === "paga",
        accountId: card.payerAccountId,
        accountName: accName(card.payerAccountId),
        cardId: card.id,
      });
    }
  }
  // Contas fixas: vencidas e não pagas (até 7 dias) e as que vencem nos próximos 7 dias.
  // As do cartão com lançamento automático ficam de fora (vão sozinhas para a fatura).
  for (const offset of [-1, 0, 1]) {
    const first = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    const y = first.getFullYear();
    const m = first.getMonth();
    for (const b of data.fixedBills) {
      if (!billActiveIn(b, y, m) || (b.cardId && b.autoLaunch !== false)) continue;
      const d = dateIn(y, m, b.dueDay);
      const paidKey = billPaidKey(data, b.id, y, m);
      const late = d < today && d.getTime() >= today.getTime() - 7 * DAY && !paidKey;
      if (!(inRange(d) || late)) continue;
      const txId = paidKey?.split(":").pop();
      const tx = txId ? data.transactions.find((t) => t.id === txId) : undefined;
      const payer = b.cardId ? data.cards.find((c) => c.id === b.cardId)?.name : accName(b.accountId);
      out.push({
        key: paidKey ?? billKey(b.id, d),
        date: d,
        daysLeft: daysUntil(now, d),
        label: fixedBillLabel(b),
        detail: b.person
          ? `${late ? "Parcela vencida" : "Parcela"} ${debtParcelIn(b, y, m)}/${b.installments ?? "?"}`
          : late
            ? "Conta fixa vencida"
            : b.variable
              ? "Conta fixa · valor estimado"
              : "Conta fixa",
        amount: tx?.amount ?? b.amount,
        kind: "bill",
        paid: !!paidKey,
        accountId: b.accountId,
        accountName: payer ? `${b.cardId ? "Cartão " : ""}${payer}` : "",
        billId: b.id,
      });
    }
  }
  // Entradas previstas: dos últimos 7 dias (se ainda não confirmadas) até os próximos 7.
  for (const offset of [-1, 0, 1]) {
    for (const i of data.incomes) {
      const d = dateIn(now.getFullYear(), now.getMonth() + offset, i.day);
      const received = incomeReceivedKey(data, i.id, d.getFullYear(), d.getMonth());
      const late = d < today && d.getTime() >= today.getTime() - 7 * DAY;
      if (!(inRange(d) || (late && !received))) continue;
      out.push({
        key: received ?? `income:${i.id}:${d.getFullYear()}-${d.getMonth()}`,
        date: d,
        daysLeft: daysUntil(now, d),
        label: i.name,
        detail: received ? "Recebida" : late ? "Prevista (atrasada?)" : "Entrada prevista",
        amount: i.amount,
        kind: "income",
        paid: !!received,
        accountId: i.accountId,
        accountName: accName(i.accountId),
        incomeId: i.id,
      });
    }
  }
  return out.sort((a, b) => a.date.getTime() - b.date.getTime());
}

/* ---------- Parcelas comprometidas ---------- */

export type InstallmentMonth = { due: Date; total: number; items: { label: string; amount: number; n: number; total: number; card: string }[] };

/** Quanto de cada uma das próximas 6 faturas já está tomado por parcelas. */
export function installmentsAhead(data: FinanceData, now: Date, cardId?: string): InstallmentMonth[] {
  const charges = cardCharges(data).filter((c) => c.total > 1 && (!cardId || c.cardId === cardId));
  return Array.from({ length: 6 }, (_, i) => {
    const first = new Date(now.getFullYear(), now.getMonth() + 1 + i, 1);
    const mine = charges.filter((c) => sameMonth(c.due, first.getFullYear(), first.getMonth()));
    return {
      due: first,
      total: sum(mine),
      items: mine.map((c) => ({ label: c.tx.description, amount: c.amount, n: c.n, total: c.total, card: data.cards.find((x) => x.id === c.cardId)!.name })),
    };
  });
}

/** Compras parceladas de um cartão que ainda têm parcelas por vir. */
export function activeInstallments(data: FinanceData, card: CreditCard, now: Date) {
  const today = startOfDay(now);
  return data.transactions
    .filter((t) => t.kind === "expense" && t.cardId === card.id && (t.installments ?? 1) > 1)
    .map((t) => {
      // Parcelas canceladas por reembolso saem da conta.
      const total = chargedInstallments(data, t);
      const first = firstDueDate(card, t.date);
      const dues = Array.from({ length: total }, (_, k) => dateIn(first.getFullYear(), first.getMonth() + k, card.dueDay));
      const done = dues.filter((d) => d < today).length;
      const parcels = splitEqually(t.amount, t.installments!).slice(0, total);
      return { tx: t, total, done, parcel: parcels[Math.min(done, total - 1)], remaining: round2(parcels.slice(done).reduce((s, p) => s + p, 0)), last: dues[total - 1] };
    })
    .filter((x) => x.done < x.total)
    .sort((a, b) => a.last.getTime() - b.last.getTime());
}

/* ---------- Resumo da semana ---------- */

export type WeekSummary = { total: number; prevTotal: number; deltaPct: number | null; days: number };

/** Gastos de domingo até hoje, comparados ao mesmo trecho da semana anterior. */
export function weekSummary(data: FinanceData, now: Date): WeekSummary {
  const today = startOfDay(now);
  const start = new Date(today.getTime() - today.getDay() * DAY);
  const end = new Date(today.getTime() + DAY);
  const prevStart = new Date(start.getTime() - 7 * DAY);
  const prevEnd = new Date(end.getTime() - 7 * DAY);
  const entries = [-2, -1, 0].flatMap((k) => {
    const d = new Date(now.getFullYear(), now.getMonth() + k, 1);
    return monthSpending(data, d.getFullYear(), d.getMonth());
  });
  const inRange = (a: Date, b: Date) => entries.filter((e) => e.date >= a && e.date < b).reduce((s, e) => s + e.amount, 0);
  const total = inRange(start, end);
  const prevTotal = inRange(prevStart, prevEnd);
  return { total, prevTotal, deltaPct: prevTotal > 0 ? ((total - prevTotal) / prevTotal) * 100 : null, days: today.getDay() + 1 };
}

/* ---------- Destaque do mês ---------- */

export function monthInsight(cats: CategoryTotal[]): { text: string; tone: "good" | "bad" | "neutral" } | null {
  const comparable = cats.filter((c) => c.prev > 50 && c.id !== "contas" && c.id !== "outros");
  if (!comparable.length) return null;
  const withDelta = comparable.map((c) => ({ ...c, delta: ((c.total - c.prev) / c.prev) * 100 }));
  const best = withDelta.reduce((a, b) => (b.delta < a.delta ? b : a));
  const worst = withDelta.reduce((a, b) => (b.delta > a.delta ? b : a));
  const label = (id: CategoryId) => CATEGORIES.find((c) => c.id === id)!.label.toLowerCase();
  if (best.delta <= -10)
    return { text: `Você gastou ${Math.abs(Math.round(best.delta))}% menos com ${label(best.id)} que no mesmo período do mês passado.`, tone: "good" };
  if (worst.delta >= 15)
    return { text: `Atenção: ${label(worst.id)} está ${Math.round(worst.delta)}% acima do mesmo período do mês passado.`, tone: "bad" };
  return { text: "Seus gastos estão parecidos com os do mesmo período do mês passado.", tone: "neutral" };
}

/* ---------- Orçamentos ---------- */

export type BudgetLevel = "sem" | "ok" | "atencao" | "estourou";
export type BudgetLine = {
  key: CategoryId;
  limit?: number;
  spent: number;
  pct: number;
  remaining: number;
  /** Quanto ainda dá para gastar por dia até o fim do mês (só no mês atual). */
  perDay: number | null;
  level: BudgetLevel;
};

const levelOf = (pct: number, hasLimit: boolean): BudgetLevel => (!hasLimit ? "sem" : pct > 100 ? "estourou" : pct >= 80 ? "atencao" : "ok");

function budgetLine(limit: number | undefined, spent: number, now: Date, y: number, m: number) {
  const pct = limit ? (spent / limit) * 100 : 0;
  const remaining = limit ? limit - spent : 0;
  const daysLeft = sameMonth(now, y, m) ? daysInMonth(y, m) - now.getDate() + 1 : 0;
  return { limit, spent, pct, remaining, perDay: limit && daysLeft > 0 ? Math.max(0, remaining) / daysLeft : null, level: levelOf(pct, !!limit) };
}

/** Gasto × limite de cada categoria no mês (todas as categorias, com ou sem limite). */
export function budgetLines(data: FinanceData, now: Date, y: number, m: number): BudgetLine[] {
  const spending = monthSpending(data, y, m);
  return CATEGORIES.map((c) => {
    const limit = data.budgets.find((b) => b.key === c.id)?.amount;
    const spent = sum(spending.filter((e) => e.tx.categoryId === c.id));
    return { key: c.id, ...budgetLine(limit, spent, now, y, m) };
  });
}

/** Teto total do mês (todas as categorias). */
export function totalBudget(data: FinanceData, now: Date, y: number, m: number) {
  const limit = data.budgets.find((b) => b.key === "total")?.amount;
  return budgetLine(limit, sum(monthSpending(data, y, m)), now, y, m);
}

/** Meta de economia mensal (undefined = sem meta). */
export const savingGoalOf = (data: FinanceData) => data.budgets.find((b) => b.key === "saving")?.amount;

/**
 * Sugestão de limite por categoria: média dos últimos 3 meses completos que tiveram lançamentos,
 * arredondada para cima de 50 em 50.
 */
export function suggestBudgets(data: FinanceData, now: Date): { key: CategoryId; amount: number; months: number }[] {
  const months: { y: number; m: number }[] = [];
  for (let k = 1; k <= 3; k++) {
    const d = new Date(now.getFullYear(), now.getMonth() - k, 1);
    if (monthSpending(data, d.getFullYear(), d.getMonth()).length) months.push({ y: d.getFullYear(), m: d.getMonth() });
  }
  if (!months.length) return [];
  return CATEGORIES.map((c) => {
    const total = months.reduce((s, mm) => s + sum(monthSpending(data, mm.y, mm.m).filter((e) => e.tx.categoryId === c.id)), 0);
    const avg = total / months.length;
    return { key: c.id, amount: Math.ceil(avg / 50) * 50, months: months.length };
  }).filter((s) => s.amount > 0);
}

/* ---------- Metas de economia ---------- */

export type GoalProgress = { saved: number; pct: number; remaining: number; monthsLeft: number | null; perMonth: number | null; late: boolean };

export function goalProgress(data: FinanceData, goalId: string, now: Date): GoalProgress {
  const goal = data.goals.find((g) => g.id === goalId)!;
  const saved = sum(data.contributions.filter((c) => c.goalId === goalId));
  const remaining = Math.max(0, goal.target - saved);
  let monthsLeft: number | null = null;
  if (goal.deadline) {
    monthsLeft = (goal.deadline.getFullYear() - now.getFullYear()) * 12 + (goal.deadline.getMonth() - now.getMonth());
  }
  const late = monthsLeft !== null && monthsLeft < 0 && remaining > 0;
  return {
    saved,
    pct: Math.min(100, (saved / goal.target) * 100),
    remaining,
    monthsLeft,
    perMonth: monthsLeft !== null && monthsLeft >= 0 ? remaining / Math.max(1, monthsLeft + 1) : null,
    late,
  };
}
