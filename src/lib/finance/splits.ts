// Cálculos de Dividir gastos. Saldo positivo = a pessoa te deve; negativo = você deve a ela.
import { firstDueDate, startOfDay } from "./calc";
import type { FinanceData, Person, Settlement, Split, SplitGroup, SplitShare } from "./types";

const round2 = (n: number) => Math.round(n * 100) / 100;
const DAY = 86_400_000;

export const myShareOf = (s: Split) => s.shares.find((x) => x.personId === null)?.amount ?? 0;
export const shareOf = (s: Split, personId: string) => s.shares.find((x) => x.personId === personId)?.amount ?? 0;
export const personName = (data: FinanceData, id: string | null) => (id === null ? "Você" : (data.people.find((p) => p.id === id)?.name ?? "Pessoa removida"));

/** Divide um valor em partes iguais, com os centavos que sobram indo para os primeiros. */
export function splitEqually(total: number, n: number): number[] {
  if (n <= 0) return [];
  const cents = Math.round(total * 100);
  const base = Math.floor(cents / n);
  return Array.from({ length: n }, (_, i) => (base + (i < cents - base * n ? 1 : 0)) / 100);
}

/** Parte de cada um proporcional a pesos (ex.: porcentagens), somando exatamente o total. */
export function splitByWeights(total: number, weights: number[]): number[] {
  const sum = weights.reduce((s, w) => s + w, 0);
  if (sum <= 0) return weights.map(() => 0);
  const cents = Math.round(total * 100);
  const raw = weights.map((w) => (cents * w) / sum);
  const floor = raw.map(Math.floor);
  let rest = cents - floor.reduce((s, v) => s + v, 0);
  const order = raw.map((v, i) => ({ i, frac: v - Math.floor(v) })).sort((a, b) => b.frac - a.frac);
  for (const o of order) {
    if (rest <= 0) break;
    floor[o.i]++;
    rest--;
  }
  return floor.map((c) => c / 100);
}

/** Parcelas de uma divisão ligada a uma compra parcelada no seu cartão (alguém usou o seu cartão). */
export function splitInstallments(data: FinanceData, s: Split) {
  if (s.payerId !== null || !s.transactionId) return null;
  const tx = data.transactions.find((t) => t.id === s.transactionId);
  if (!tx?.cardId || (tx.installments ?? 1) < 2) return null;
  const card = data.cards.find((c) => c.id === tx.cardId);
  if (!card) return null;
  const first = firstDueDate(card, tx.date);
  const n = tx.installments!;
  const dues = Array.from({ length: n }, (_, k) => new Date(first.getFullYear(), first.getMonth() + k, Math.min(card.dueDay, new Date(first.getFullYear(), first.getMonth() + k + 1, 0).getDate())));
  return { n, dues, card };
}

export type LedgerEntry = {
  date: Date;
  description: string;
  /** Positivo: aumenta o que a pessoa te deve. Negativo: aumenta o que você deve. */
  amount: number;
  /** Parte que ainda vai vencer (parcelas futuras de quem usou o seu cartão). */
  future: number;
  split?: Split;
  settlement?: Settlement;
  detail: string;
};

/** Tudo que aconteceu com uma pessoa, do mais novo para o mais antigo. */
export function personLedger(data: FinanceData, now: Date, personId: string): LedgerEntry[] {
  const out: LedgerEntry[] = [];
  const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  for (const s of data.splits) {
    if (s.payerId === null) {
      const share = shareOf(s, personId);
      if (!share) continue;
      const inst = splitInstallments(data, s);
      if (inst) {
        // Só as parcelas que vencem até o fim deste mês entram no saldo; as outras são "a vencer".
        const due = inst.dues.filter((d) => d < endOfMonth).length;
        const parcel = share / inst.n;
        const now$ = round2(parcel * due);
        out.push({ date: s.date, description: s.description, amount: now$, future: round2(share - now$), split: s, detail: `${due}/${inst.n} parcelas vencidas · Cartão ${inst.card.name}` });
      } else out.push({ date: s.date, description: s.description, amount: share, future: 0, split: s, detail: `Você pagou ${fmtTotal(s)}` });
    } else if (s.payerId === personId) {
      const mine = myShareOf(s);
      if (mine) out.push({ date: s.date, description: s.description, amount: -mine, future: 0, split: s, detail: `Pagou ${fmtTotal(s)}` });
    }
  }
  for (const st of data.settlements) {
    if (st.personId !== personId) continue;
    out.push({ date: st.date, description: st.amount > 0 ? "Te pagou" : "Você pagou", amount: -st.amount, future: 0, settlement: st, detail: st.note ?? "" });
  }
  return out.sort((a, b) => b.date.getTime() - a.date.getTime());
}
const fmtTotal = (s: Split) => `R$ ${s.total.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export type PersonBalance = {
  person: Person;
  balance: number;
  future: number;
  /** Divisão mais antiga ainda em aberto (para lembrar de cobrar). */
  openSince: Date | null;
  last: Date | null;
  ledger: LedgerEntry[];
};

export function personBalances(data: FinanceData, now: Date): PersonBalance[] {
  return data.people
    .map((person) => {
      const ledger = personLedger(data, now, person.id);
      const balance = round2(ledger.reduce((s, e) => s + e.amount, 0));
      const future = round2(ledger.reduce((s, e) => s + e.future, 0));
      // Abertas: as dívidas mais novas que somam o saldo atual.
      let openSince: Date | null = null;
      if (balance > 0) {
        let acc = 0;
        for (const e of ledger) {
          if (e.amount <= 0) continue;
          acc += e.amount;
          openSince = e.date;
          if (acc >= balance - 0.005) break;
        }
      }
      return { person, balance, future, openSince, last: ledger[0]?.date ?? null, ledger };
    })
    .sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance) || (b.last?.getTime() ?? 0) - (a.last?.getTime() ?? 0));
}

export function splitTotals(data: FinanceData, now: Date) {
  const list = personBalances(data, now);
  return {
    toReceive: round2(list.filter((p) => p.balance > 0).reduce((s, p) => s + p.balance, 0)),
    toPay: round2(list.filter((p) => p.balance < 0).reduce((s, p) => s - p.balance, 0)),
    future: round2(list.reduce((s, p) => s + p.future, 0)),
    list,
  };
}

/** Quanto você deve, no total, a outras pessoas (entra como "a pagar" no disponível do mês). */
export const owedToPeople = (data: FinanceData, now: Date) => splitTotals(data, now).toPay;

/** Resumo de um grupo: total gasto e quanto cada um (você incluído) pagou a mais ou a menos. */
export function groupSummary(data: FinanceData, g: SplitGroup) {
  const splits = data.splits.filter((s) => s.groupId === g.id);
  const total = round2(splits.reduce((s, x) => s + x.total, 0));
  const ids: (string | null)[] = [null, ...g.memberIds];
  const net = new Map<string | null, number>(ids.map((i) => [i, 0]));
  for (const s of splits) {
    net.set(s.payerId, (net.get(s.payerId) ?? 0) + s.total);
    for (const sh of s.shares) net.set(sh.personId, (net.get(sh.personId) ?? 0) - sh.amount);
  }
  const mine = round2(splits.reduce((s, x) => s + myShareOf(x), 0));
  return {
    splits,
    total,
    mine,
    members: [...net.entries()].map(([personId, v]) => ({ personId, name: personName(data, personId), net: round2(v) })),
  };
}

/** Fator da sua parte num lançamento dividido (1 = tudo seu; 0 = tudo de outra pessoa). */
export function shareFactors(data: FinanceData) {
  const map = new Map<string, number>();
  for (const s of data.splits ?? []) if (s.transactionId && s.payerId === null && s.total > 0) map.set(s.transactionId, Math.max(0, Math.min(1, myShareOf(s) / s.total)));
  return map;
}

/** Avisos de cobrança do dia: dívida aberta há 15 dias e parcela de quem usou o seu cartão vencendo hoje. */
export function chargeNotices(data: FinanceData, now: Date) {
  const today = startOfDay(now);
  const out: { key: string; text: string; amount: number }[] = [];
  const balances = new Map(personBalances(data, now).map((p) => [p.person.id, p.balance]));
  for (const s of data.splits) {
    if (s.payerId !== null) continue;
    const inst = splitInstallments(data, s);
    for (const sh of s.shares) {
      if (!sh.personId || (balances.get(sh.personId) ?? 0) <= 0) continue;
      const name = personName(data, sh.personId);
      if (inst) {
        const k = inst.dues.findIndex((d) => startOfDay(d).getTime() === today.getTime());
        if (k >= 0) out.push({ key: `cobp:${s.id}:${sh.personId}:${k + 1}`, text: `Hoje vence a parcela ${k + 1}/${inst.n} de ${s.description} que ${name} te paga`, amount: sh.amount / inst.n });
      } else if (Math.round((today.getTime() - startOfDay(s.date).getTime()) / DAY) === 15) {
        out.push({ key: `cob15:${s.id}:${sh.personId}`, text: `${name} te deve ${s.description} há 15 dias. Que tal cobrar?`, amount: sh.amount });
      }
    }
  }
  return out;
}

/** Texto pronto para cobrar pelo WhatsApp. */
export function chargeMessage(data: FinanceData, now: Date, b: PersonBalance, fmt: (n: number) => string) {
  const open = b.ledger.filter((e) => e.amount > 0).slice(0, 8);
  const lines = open.map((e) => `• ${e.description} (${e.date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}): ${fmt(e.amount)}`);
  return [`Oi, ${b.person.name}! Tudo bem? Passando para lembrar das nossas divisões: ficou ${fmt(b.balance)} no total.`, "", ...lines, "", "Pode me mandar quando der? Obrigado! 😊"].join("\n");
}

export type ShareInput = SplitShare;
