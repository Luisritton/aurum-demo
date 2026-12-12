import { CATEGORIES, categoryById, type CategoryId } from "@/lib/categories";
import { monthSpending, type SpendEntry } from "./calc";
import type { FinanceData, Transaction } from "./types";

/** Cálculos da tela de Relatórios. Gastos seguem a mesma regra da tela inicial (parcela conta mês a mês). */

export type MonthKey = { y: number; m: number };
export type MonthRow = MonthKey & { label: string; income: number; expense: number; left: number; balance: number | null };

const MONTH_SHORT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const monthShortLabel = (y: number, m: number, withYear = false) => {
  const d = new Date(y, m, 1);
  return `${MONTH_SHORT[d.getMonth()]}${withYear ? `/${String(d.getFullYear()).slice(2)}` : ""}`;
};

const sum = (xs: { amount: number }[]) => xs.reduce((s, x) => s + x.amount, 0);
const inMonth = (d: Date, y: number, m: number) => d.getFullYear() === y && d.getMonth() === m;

const isNoBalance = (data: FinanceData, txId: string) =>
  data.paidBills.some((k) => k === `nobal:${txId}` || (k.startsWith("income:") && k.includes(":nobal:") && k.endsWith(`:${txId}`)));

/** Primeiro mês com algum lançamento ou movimentação (início do histórico). */
export function firstDataMonth(data: FinanceData): MonthKey | null {
  let min: Date | null = null;
  for (const t of data.transactions) if (t.categoryId !== "anterior" && (!min || t.date < min)) min = t.date;
  for (const mv of data.movements) if (!min || mv.date < min) min = mv.date;
  return min ? { y: min.getFullYear(), m: min.getMonth() } : null;
}

/** Meses do período (até `count`), terminando no mês de referência e sem passar do início do histórico. */
export function reportMonths(data: FinanceData, refY: number, refM: number, count: number): MonthKey[] {
  const first = firstDataMonth(data);
  const out: MonthKey[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(refY, refM - i, 1);
    if (first && (d.getFullYear() < first.y || (d.getFullYear() === first.y && d.getMonth() < first.m))) continue;
    out.push({ y: d.getFullYear(), m: d.getMonth() });
  }
  return out.length ? out : [{ y: refY, m: refM }];
}

export const monthIncome = (data: FinanceData, y: number, m: number) =>
  sum(data.transactions.filter((t) => t.kind === "income" && t.categoryId !== "anterior" && inMonth(t.date, y, m)));

/**
 * Saldo total das contas no fim de um mês, recalculado de trás para frente a partir do saldo de hoje
 * (desfaz lançamentos em conta e movimentações posteriores). null para meses futuros.
 */
export function balanceAtMonthEnd(data: FinanceData, now: Date, y: number, m: number): number | null {
  const end = new Date(y, m + 1, 1);
  if (end > now) return y === now.getFullYear() && m === now.getMonth() ? sum(data.accounts.map((a) => ({ amount: a.balance }))) : null;
  let total = sum(data.accounts.map((a) => ({ amount: a.balance })));
  for (const t of data.transactions) {
    if (!t.accountId || t.cardId || t.date < end || isNoBalance(data, t.id)) continue;
    if (t.kind === "refund" && t.cancelFrom) continue;
    total -= t.kind === "expense" ? -t.amount : t.amount;
  }
  for (const mv of data.movements) if (mv.date >= end) total -= mv.amount;
  return Math.round(total * 100) / 100;
}

export function monthRows(data: FinanceData, now: Date, months: MonthKey[]): MonthRow[] {
  const years = new Set(months.map((k) => k.y));
  return months.map(({ y, m }) => {
    const income = monthIncome(data, y, m);
    const expense = sum(monthSpending(data, y, m));
    return { y, m, label: monthShortLabel(y, m, years.size > 1), income, expense, left: income - expense, balance: balanceAtMonthEnd(data, now, y, m) };
  });
}

export function periodEntries(data: FinanceData, months: MonthKey[]): SpendEntry[] {
  return months.flatMap(({ y, m }) => monthSpending(data, y, m));
}

export type Ranked = { key: string; label: string; total: number; count: number; pct: number };

/** Total por categoria no período (maior primeiro). */
export function categoryRanking(entries: SpendEntry[]): (Ranked & { id: CategoryId })[] {
  const total = sum(entries) || 1;
  return CATEGORIES.map((c) => {
    const mine = entries.filter((e) => e.tx.categoryId === c.id);
    const t = sum(mine);
    return { id: c.id, key: c.id, label: c.label, total: t, count: mine.length, pct: (t / total) * 100 };
  })
    .filter((r) => r.total > 0)
    .sort((a, b) => b.total - a.total);
}

/** Nome da loja sem "3/10", "(2/5)", "parcela 2" e com maiúsculas/minúsculas juntadas. */
export function storeName(description: string) {
  const clean = description
    .replace(/\(?\s*\d{1,2}\s*\/\s*\d{1,2}\s*\)?/g, "")
    .replace(/\bparc(ela)?\.?\s*\d+/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return clean || description.trim();
}

export function storeRanking(entries: SpendEntry[], limit = 10): Ranked[] {
  const map = new Map<string, Ranked>();
  const total = sum(entries) || 1;
  for (const e of entries) {
    const label = storeName(e.tx.description);
    const key = label.toLocaleLowerCase("pt-BR");
    const r = map.get(key) ?? { key, label, total: 0, count: 0, pct: 0 };
    r.total += e.amount;
    // Compra parcelada conta como uma compra só.
    if (!e.n || e.n === 1) r.count += 1;
    map.set(key, r);
  }
  return [...map.values()]
    .map((r) => ({ ...r, count: Math.max(1, r.count), pct: (r.total / total) * 100 }))
    .filter((r) => r.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, limit);
}

/** Quanto foi em cada cartão e em cada conta. */
export function sourceRanking(data: FinanceData, entries: SpendEntry[]): (Ranked & { kind: "card" | "account" | "none"; color?: string })[] {
  const map = new Map<string, Ranked & { kind: "card" | "account" | "none"; color?: string }>();
  const total = sum(entries) || 1;
  for (const e of entries) {
    const card = e.tx.cardId ? data.cards.find((c) => c.id === e.tx.cardId) : undefined;
    const acc = !card && e.tx.accountId ? data.accounts.find((a) => a.id === e.tx.accountId) : undefined;
    const key = card ? `card:${card.id}` : acc ? `acc:${acc.id}` : "none";
    const r = map.get(key) ?? {
      key,
      label: card ? `Cartão ${card.name}` : acc ? acc.name : "Sem conta",
      total: 0,
      count: 0,
      pct: 0,
      kind: card ? ("card" as const) : acc ? ("account" as const) : ("none" as const),
      color: card?.color ?? acc?.color,
    };
    r.total += e.amount;
    r.count += 1;
    map.set(key, r);
  }
  return [...map.values()].map((r) => ({ ...r, pct: (r.total / total) * 100 })).sort((a, b) => b.total - a.total);
}

/** Este mês × mês anterior, por categoria. */
export function categoryComparison(data: FinanceData, y: number, m: number) {
  const now = monthSpending(data, y, m);
  const prev = monthSpending(data, y, m - 1);
  return CATEGORIES.map((c) => {
    const a = sum(now.filter((e) => e.tx.categoryId === c.id));
    const b = sum(prev.filter((e) => e.tx.categoryId === c.id));
    return { id: c.id, label: c.label, current: a, previous: b, diff: a - b, pct: b > 0 ? ((a - b) / b) * 100 : null };
  })
    .filter((r) => r.current > 0 || r.previous > 0)
    .sort((x, y2) => Math.abs(y2.diff) - Math.abs(x.diff));
}

/** Gasto por categoria em cada mês (para as linhas de evolução). */
export function categorySeries(data: FinanceData, months: MonthKey[]) {
  const perMonth = months.map(({ y, m }) => monthSpending(data, y, m));
  return CATEGORIES.map((c) => ({
    id: c.id,
    label: c.label,
    color: c.color,
    values: perMonth.map((entries) => sum(entries.filter((e) => e.tx.categoryId === c.id))),
  }));
}

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const WEEKDAY_NAMES = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/** Gasto por dia da semana no período (só compras do dia a dia: sem contas fixas, assinaturas e parcelas). */
export function weekdaySpending(entries: SpendEntry[]) {
  const totals = WEEKDAYS.map((label, i) => ({ label, name: WEEKDAY_NAMES[i], total: 0, count: 0 }));
  for (const e of entries) {
    if (e.total || ["contas", "assinaturas"].includes(e.tx.categoryId)) continue;
    const d = e.tx.date.getDay();
    totals[d].total += e.amount;
    totals[d].count += 1;
  }
  return totals;
}

/** Quanto as contas fixas e assinaturas pesam na renda fixa. */
export function fixedWeight(data: FinanceData, y: number, m: number) {
  const income = data.incomes.reduce((s, i) => s + i.amount, 0);
  const start = new Date(y, m, 1);
  const fixed = data.fixedBills
    .filter((b) => !b.paused && !b.person && (!b.endDate || b.endDate >= start))
    .reduce((s, b) => s + b.amount, 0);
  return { income, fixed, pct: income > 0 ? (fixed / income) * 100 : null };
}

/** Planilha CSV (separada por ponto e vírgula, como o Excel brasileiro espera). */
export function transactionsCsv(data: FinanceData, months: MonthKey[]) {
  const rows: Transaction[] = data.transactions
    .filter((t) => months.some(({ y, m }) => inMonth(t.date, y, m)))
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  const esc = (s: string) => (/[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const money = (n: number) => n.toFixed(2).replace(".", ",");
  const lines = [["Data", "Descrição", "Categoria", "Tipo", "Valor", "Conta ou cartão", "Parcelas"].join(";")];
  for (const t of rows) {
    const card = t.cardId ? data.cards.find((c) => c.id === t.cardId) : undefined;
    const acc = t.accountId ? data.accounts.find((a) => a.id === t.accountId) : undefined;
    lines.push(
      [
        t.date.toLocaleDateString("pt-BR"),
        esc(t.description),
        esc(categoryById(t.categoryId).label),
        t.kind === "income" ? "Entrada" : t.kind === "refund" ? "Reembolso" : "Gasto",
        money(t.kind === "expense" ? -t.amount : t.amount),
        esc(card ? `Cartão ${card.name}` : (acc?.name ?? "")),
        t.installments && t.installments > 1 ? String(t.installments) : "",
      ].join(";"),
    );
  }
  // BOM: faz o Excel reconhecer os acentos.
  return "﻿" + lines.join("\r\n");
}
