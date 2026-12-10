// "Saldo anterior ao app": gastos no cartão feitos antes de usar o app.
// Viram lançamentos da categoria "anterior", colocados na fatura certa pela data.
import { activeInstallments, cardBills, dateIn, firstDueDate, startOfDay, type Bill } from "./calc";
import type { CreditCard, FinanceData, Transaction } from "./types";

const round2 = (n: number) => Math.round(n * 100) / 100;
const DAY = 86_400_000;

export const OPENING_LABEL = {
  closed: "Saldo anterior · fatura fechada",
  open: "Saldo anterior · fatura atual",
  lump: "Saldo anterior · parcelas (sem detalhe)",
};

export type OpeningInfo = {
  /** Fatura que já fechou e ainda não venceu (só existe entre o fechamento e o vencimento). */
  closedBill?: Bill;
  openBill: Bill;
  /** Vencimento da fatura seguinte à aberta (para onde vai o valor "sem detalhe"). */
  nextDue: Date;
  /** Compras antigas parceladas e valores "sem detalhe" que ainda têm o que pagar. */
  oldInstallments: { tx: Transaction; parcel: number; left: number; remaining: number; lump: boolean }[];
};

export function openingInfo(data: FinanceData, card: CreditCard, now: Date): OpeningInfo {
  const today = startOfDay(now);
  const bills = cardBills(data, card, now);
  const openBill = bills.find((b) => today <= b.closing)!;
  const closedBill = bills.find((b) => b.closing < today && b.due >= today);
  const nextDue = dateIn(openBill.due.getFullYear(), openBill.due.getMonth() + 1, card.dueDay);

  const installments = activeInstallments(data, card, now)
    .filter((i) => i.tx.categoryId === "anterior")
    .map((i) => ({ tx: i.tx, parcel: i.parcel, left: i.total - i.done, remaining: i.remaining, lump: false }));
  const lumps = data.transactions
    .filter((t) => t.cardId === card.id && t.categoryId === "anterior" && t.description === OPENING_LABEL.lump)
    .filter((t) => bills.some((b) => b.due >= today && b.charges.some((c) => c.tx.id === t.id)))
    .map((t) => ({ tx: t, parcel: t.amount, left: 1, remaining: t.amount, lump: true }));
  return { closedBill, openBill, nextDue, oldInstallments: [...installments, ...lumps] };
}

/**
 * Compra no cartão marcada como "já está no valor usado": transforma parte do saldo anterior
 * da mesma fatura nessa compra (o total da fatura não muda). Só para compras à vista.
 */
export function absorbIntoBill(data: FinanceData, card: CreditCard, tx: Transaction): { update: { id: string; amount: number }[]; remove: string[] } | { error: string } {
  const due = startOfDay(firstDueDate(card, tx.date)).getTime();
  const openings = data.transactions
    .filter((t) => t.cardId === card.id && t.categoryId === "anterior" && (t.installments ?? 1) === 1 && t.id !== tx.id && startOfDay(firstDueDate(card, t.date)).getTime() === due)
    .sort((a, b) => b.amount - a.amount);
  const available = round2(openings.reduce((s, t) => s + t.amount, 0));
  if (available + 0.005 < tx.amount) {
    const mes = new Date(due).toLocaleDateString("pt-BR", { month: "long" });
    const valor = available.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    return { error: `A fatura de ${mes} só tem ${valor} de saldo anterior para absorver esta compra. Desmarque a opção ou ajuste o valor usado do cartão.` };
  }
  const out = { update: [] as { id: string; amount: number }[], remove: [] as string[] };
  let need = tx.amount;
  for (const t of openings) {
    if (need <= 0.005) break;
    if (t.amount > need) {
      out.update.push({ id: t.id, amount: round2(t.amount - need) });
      need = 0;
    } else {
      out.remove.push(t.id);
      need = round2(need - t.amount);
    }
  }
  return out;
}

/** Devolve à fatura o saldo anterior que uma compra tinha absorvido (ao apagar ou desmarcar). */
export const restoreOpeningTx = (tx: Transaction): Transaction => ({
  id: crypto.randomUUID(),
  date: tx.date,
  description: OPENING_LABEL.open,
  amount: tx.amount,
  kind: "expense",
  categoryId: "anterior",
  cardId: tx.cardId,
});

export type OpeningTargets = {
  /** Quanto a fatura fechada deve ficar (a pagar). */
  closed?: number;
  /** Quanto a fatura aberta deve ficar. */
  open: number;
  newInstallments: { name: string; parcel: number; left: number }[];
  lump?: number;
  /** Compras antigas que o usuário removeu da lista. */
  removeIds: string[];
};

export type OpeningPlan = { add: Transaction[]; update: { id: string; amount: number }[]; remove: string[] };

/**
 * Calcula o que criar, mudar ou apagar para as faturas ficarem com os valores informados.
 * Só mexe nos lançamentos de "saldo anterior"; compras registradas no app nunca são alteradas.
 */
export function planOpening(data: FinanceData, card: CreditCard, now: Date, targets: OpeningTargets): OpeningPlan | { error: string } {
  const info = openingInfo(data, card, now);
  const plan: OpeningPlan = { add: [], update: [], remove: [...targets.removeIds] };
  const base = { kind: "expense" as const, categoryId: "anterior" as const, cardId: card.id };

  const adjust = (bill: Bill, target: number, date: Date, label: string, name: string): string | null => {
    // Compras antigas parceladas que o usuário removeu também saem da conta desta fatura.
    const removed = bill.charges.filter((c) => targets.removeIds.includes(c.tx.id)).reduce((s, c) => s + c.amount, 0);
    const current = round2(bill.remaining - removed);
    const delta = round2(target - current);
    if (Math.abs(delta) < 0.005) return null;
    if (delta > 0) {
      plan.add.push({ ...base, id: crypto.randomUUID(), date, description: label, amount: delta });
      return null;
    }
    // Diminuir: tira primeiro dos ajustes de saldo anterior desta fatura (os maiores primeiro).
    let need = -delta;
    const adjustable = bill.charges
      .filter((c) => c.tx.categoryId === "anterior" && c.total === 1 && c.tx.description !== OPENING_LABEL.lump && !targets.removeIds.includes(c.tx.id))
      .sort((a, b) => b.amount - a.amount);
    for (const c of adjustable) {
      if (need <= 0.005) break;
      if (c.amount > need) {
        plan.update.push({ id: c.tx.id, amount: round2(c.amount - need) });
        need = 0;
      } else {
        plan.remove.push(c.tx.id);
        need = round2(need - c.amount);
      }
    }
    if (need > 0.005) {
      // O mínimo possível é o que foi comprado e registrado no app (fora os ajustes).
      const registered = round2(current - adjustable.reduce((s, c) => s + c.amount, 0));
      return `A ${name} já tem ${registered.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} em compras registradas no app. O valor não pode ficar menor que isso.`;
    }
    return null;
  };

  if (info.closedBill && targets.closed !== undefined) {
    const err = adjust(info.closedBill, targets.closed, new Date(info.closedBill.closing.getTime()), OPENING_LABEL.closed, "fatura fechada");
    if (err) return { error: err };
  }
  const err = adjust(info.openBill, targets.open, startOfDay(now), OPENING_LABEL.open, "fatura atual");
  if (err) return { error: err };

  for (const i of targets.newInstallments) {
    plan.add.push({ ...base, id: crypto.randomUUID(), date: startOfDay(now), description: i.name, amount: round2(i.parcel * i.left), installments: i.left > 1 ? i.left : undefined });
  }
  if (targets.lump && targets.lump > 0) {
    // Data logo depois do fechamento da fatura aberta → cai na fatura seguinte.
    plan.add.push({ ...base, id: crypto.randomUUID(), date: new Date(info.openBill.closing.getTime() + DAY), description: OPENING_LABEL.lump, amount: round2(targets.lump) });
  }
  return plan;
}
