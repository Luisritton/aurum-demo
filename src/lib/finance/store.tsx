"use client";

import * as React from "react";

import { useAppState } from "@/lib/app-state";
import { absorbIntoBill, restoreOpeningTx, type OpeningPlan } from "./opening";
import { buildSampleData } from "./sample";
import { applyCategorySettings, type CategoryId, type CategorySetting } from "@/lib/categories";
import { autoLaunchDue, billKey, dateIn } from "./calc";
import type { Account, BillPayment, CreditCard, ExpectedIncome, FinanceData, FixedBill, Goal, GoalContribution, Investment, InvestmentEvent, Movement, Settlement, Split, SplitGroup, Transaction } from "./types";
import { splitEqually } from "./splits";

const uid = () => crypto.randomUUID();
const round2 = (n: number) => Math.round(n * 100) / 100;

/* ---------- Ações ---------- */

type Actions = {
  addCard: (card: Omit<CreditCard, "id">) => string;
  updateCard: (id: string, patch: Partial<CreditCard>) => void;
  setCardArchived: (id: string, archived: boolean) => void;
  deleteCard: (id: string) => void;
  reorderCards: (ids: string[]) => void;
  /** Paga (total ou parte de) uma fatura. Devolve o id do pagamento, para poder desfazer. */
  payCardBill: (p: { cardId: string; due: number; amount: number; accountId: string; date: Date }) => string;
  undoCardPayment: (paymentId: string) => void;

  addAccount: (account: Omit<Account, "id">) => string;
  updateAccount: (id: string, patch: Partial<Account>) => void;
  setAccountArchived: (id: string, archived: boolean) => void;
  deleteAccount: (id: string) => void;
  adjustBalance: (id: string, newBalance: number) => void;
  transfer: (p: { fromId: string; toId: string; amount: number; date: Date; note?: string }) => void;

  addIncome: (income: Omit<ExpectedIncome, "id">) => string;

  /* Lançamentos */
  /** inBalance: "já está no saldo" (conta) ou "já está no valor usado" (cartão). Devolve erro se não der para salvar. */
  addTransaction: (tx: Omit<Transaction, "id">, opts?: { inBalance?: boolean }) => { id?: string; error?: string };
  updateTransaction: (id: string, tx: Omit<Transaction, "id">, opts?: { inBalance?: boolean }) => { error?: string };
  deleteTransactions: (ids: string[]) => void;
  setTransactionsCategory: (ids: string[], categoryId: Transaction["categoryId"]) => void;
  /** Salário/entrada prevista que caiu: cria a entrada e tira das previstas do mês. Devolve a chave (para desfazer). */
  receiveIncome: (p: { incomeId: string; amount: number; accountId: string; date: Date; forMonth: Date; alreadyInBalance?: boolean }) => string;
  updateIncome: (id: string, patch: Partial<Omit<ExpectedIncome, "id">>) => void;
  deleteIncome: (id: string) => void;
  undoReceiveIncome: (key: string) => void;

  /** Aplica um ajuste de "saldo anterior ao app" num cartão (veja opening.ts). */
  applyOpening: (plan: OpeningPlan) => void;

  /* Contas fixas */
  addFixedBill: (bill: Omit<FixedBill, "id" | "createdAt">) => string;
  updateFixedBill: (id: string, patch: Partial<Omit<FixedBill, "id">>) => void;
  deleteFixedBill: (id: string) => void;
  /** Paga (conta) ou lança (cartão) a conta fixa de um mês, com o valor real. Devolve erro se não der. */
  payFixedBill: (p: { billId: string; forMonth: Date; amount: number; date: Date; accountId?: string; cardId?: string; inBalance?: boolean }) => { error?: string };
  /** Desfaz o pagamento/lançamento de uma conta fixa (apaga o gasto criado). */
  undoFixedBill: (key: string) => void;
  /** Lança na fatura as assinaturas no cartão que venceram (lançamento automático). */
  launchAutoBills: (bills: FixedBill[]) => void;

  /* Parcelamentos */
  /** Novo parcelamento com outra pessoa. `paidBefore`: parcelas já pagas antes do cadastro (não mexem no saldo). */
  addDebt: (bill: Omit<FixedBill, "id" | "createdAt">, paidBefore: number) => string;
  /** Muda um parcelamento com pessoa; `paidBefore` refaz as parcelas marcadas como pagas antes do cadastro. */
  updateDebt: (id: string, patch: Partial<Omit<FixedBill, "id">>, paidBefore?: number) => void;
  /** Paga uma ou mais parcelas (adiantar) de um parcelamento com pessoa num só lançamento. */
  payDebt: (p: { billId: string; months: Date[]; amount: number; date: Date; accountId: string; inBalance?: boolean }) => { error?: string };
  /** Antecipa as últimas `count` parcelas de uma compra no cartão para a fatura aberta, com desconto opcional. */
  anticipateInstallments: (p: { txId: string; count: number; discount: number; date: Date }) => { error?: string };

  /* Dividir gastos */
  addPerson: (name: string) => string;
  renamePerson: (id: string, name: string) => void;
  deletePerson: (id: string) => void;
  saveGroup: (g: Omit<SplitGroup, "id"> & { id?: string }) => string;
  deleteGroup: (id: string) => void;
  saveSplit: (sp: Omit<Split, "id"> & { id?: string }) => string;
  deleteSplit: (id: string) => void;
  /** Liga (ou remove, com null) uma divisão a um lançamento seu. */
  setTxSplit: (txId: string, sp: Omit<Split, "id" | "transactionId"> | null) => void;
  /** Acerto: amount > 0 a pessoa te pagou; < 0 você pagou a ela. Mexe no saldo da conta (a não ser que já esteja no saldo). */
  settle: (p: Omit<Settlement, "id">) => string;
  undoSettlement: (id: string) => void;

  /* Investimentos */
  saveInvestment: (inv: Omit<Investment, "id"> & { id?: string }) => string;
  deleteInvestment: (id: string) => void;
  /** Aporte (sai da conta), resgate (entra na conta) ou novo valor ("quanto vale hoje"). close: encerra a aplicação (resgate total). */
  investEvent: (e: Omit<InvestmentEvent, "id">, opts?: { close?: boolean }) => string;
  undoInvestEvent: (id: string) => void;

  /* Categorias */
  saveCategory: (c: CategorySetting) => void;
  /** Apaga uma categoria criada e move tudo o que era dela para `moveTo`. */
  deleteCategory: (id: string, moveTo: CategoryId) => void;

  /* Orçamentos e metas */
  /** Define (ou remove, com null) um limite: categoria, "total" ou "saving". */
  setBudget: (key: string, amount: number | null) => void;
  setBudgets: (items: { key: string; amount: number }[]) => void;
  addGoal: (goal: Omit<Goal, "id" | "createdAt">) => string;
  updateGoal: (id: string, patch: Partial<Omit<Goal, "id">>) => void;
  deleteGoal: (id: string) => void;
  addContribution: (c: Omit<GoalContribution, "id">) => string;
  deleteContribution: (id: string) => void;
};

type FinanceStore = {
  data: FinanceData | null;
  /** Joga fora as mudanças e volta aos dados de exemplo iniciais. */
  resetDemo: () => void;
  actions: Actions;
};

const FinanceContext = React.createContext<FinanceStore | null>(null);

/**
 * Marcadores guardados em paid_bills:
 * - "nobal:<lançamento>": gasto/entrada em conta que já estava no saldo (não mexe no saldo).
 * - "income:<entrada>:<ano-mês>:nobal:<lançamento>": salário confirmado no "Recebi" que já estava no saldo.
 * - "infatura:<lançamento>": compra no cartão que já estava no valor usado (absorveu saldo anterior da fatura).
 */
export const isNoBalanceTx = (d: FinanceData | null, txId: string) =>
  !!d?.paidBills.some((k) => k === `nobal:${txId}` || (k.startsWith("income:") && k.includes(":nobal:") && k.endsWith(`:${txId}`)));
export const isInBillTx = (d: FinanceData | null, txId: string) => !!d?.paidBills.includes(`infatura:${txId}`);

/**
 * Aplica (dir = 1) ou desfaz (dir = -1) o efeito de um lançamento:
 * gasto em conta tira do saldo, entrada soma; "já estava no saldo" não mexe;
 * compra no cartão vai para a fatura; "já estava na fatura" troca saldo anterior pela compra.
 */
function txEffect(d: FinanceData, tx: Transaction, dir: 1 | -1): FinanceData | { error: string } {
  if (tx.cardId) {
    if (!isInBillTx(d, tx.id)) return d;
    if (dir === -1) return { ...d, transactions: sortTx([restoreOpeningTx(tx), ...d.transactions]) };
    const card = d.cards.find((c) => c.id === tx.cardId);
    if (!card) return d;
    const plan = absorbIntoBill(d, card, tx);
    if ("error" in plan) return plan;
    const updates = new Map(plan.update.map((u) => [u.id, u.amount]));
    return {
      ...d,
      transactions: d.transactions.filter((t) => !plan.remove.includes(t.id)).map((t) => (updates.has(t.id) ? { ...t, amount: updates.get(t.id)! } : t)),
    };
  }
  if (!tx.accountId || isNoBalanceTx(d, tx.id)) return d;
  // Entrada e reembolso somam no saldo; gasto tira. Reembolso que só cancela parcelas não mexe no saldo.
  if (tx.kind === "refund" && tx.cancelFrom) return d;
  const delta = (tx.kind === "expense" ? -tx.amount : tx.amount) * dir;
  return { ...d, accounts: d.accounts.map((a) => (a.id === tx.accountId ? { ...a, balance: round2(a.balance + delta) } : a)) };
}

const sortTx = (txs: Transaction[]) => [...txs].sort((a, b) => b.date.getTime() - a.date.getTime());


/**
 * Dados financeiros do app (versão de demonstração).
 * Tudo é fictício e fica só na memória: recarregar a página volta ao início.
 */
export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const { now } = useAppState();
  const sample = React.useMemo(() => (now ? buildSampleData(now) : null), [now]);
  const [edited, setEdited] = React.useState<FinanceData | null>(null);
  const data = edited ?? sample;
  // Categorias do usuário (nomes, ícones, criadas): aplicadas antes de desenhar as telas.
  React.useMemo(() => applyCategorySettings(data?.categories ?? []), [data?.categories]);

  // Referência sempre atualizada para as ações (que são criadas uma vez só).
  const dataRef = React.useRef(data);
  React.useEffect(() => {
    dataRef.current = data;
  }, [data]);

  const launchedRef = React.useRef(new Set<string>());

  const actions = React.useMemo<Actions>(() => {
    const apply = (fn: (d: FinanceData) => FinanceData) => {
      const cur = dataRef.current;
      if (!cur) return;
      const next = fn(cur);
      dataRef.current = next;
      setEdited(next);
    };
    const moveBalance = (accounts: Account[], id: string, delta: number) =>
      accounts.map((a) => (a.id === id ? { ...a, balance: round2(a.balance + delta) } : a));
    const newMovement = (m: Omit<Movement, "id">): Movement => ({ ...m, id: uid() });

    return {
      /* ----- Cartões ----- */
      addCard: (card) => {
        const id = uid();
        apply(
          (d) => ({ ...d, cards: [...d.cards, { ...card, id }] }),
        );
        return id;
      },
      updateCard: (id, patch) =>
        apply(
          (d) => ({ ...d, cards: d.cards.map((c) => (c.id === id ? { ...c, ...patch } : c)) }),
        ),
      setCardArchived: (id, archived) =>
        apply(
          (d) => ({ ...d, cards: d.cards.map((c) => (c.id === id ? { ...c, archived } : c)) }),
        ),
      deleteCard: (id) =>
        apply(
          (d) => ({
            ...d,
            cards: d.cards.filter((c) => c.id !== id),
            transactions: d.transactions.filter((t) => t.cardId !== id),
            payments: d.payments.filter((p) => p.cardId !== id),
          }),
        ),
      reorderCards: (ids) =>
        apply(
          (d) => {
            const byId = new Map(d.cards.map((c) => [c.id, c]));
            const ordered = ids.map((i) => byId.get(i)!).filter(Boolean);
            return { ...d, cards: [...ordered, ...d.cards.filter((c) => !ids.includes(c.id))] };
          },
        ),
      payCardBill: ({ cardId, due, amount, accountId, date }) => {
        const payment: BillPayment = { id: uid(), cardId, due, amount: round2(amount), accountId, date };
        let mv: Movement | null = null;
        apply(
          (d) => {
            const card = d.cards.find((c) => c.id === cardId)!;
            mv = newMovement({ date, type: "bill-payment", description: `Pagamento fatura ${card.name}`, accountId, amount: -payment.amount });
            return { ...d, payments: [...d.payments, payment], accounts: moveBalance(d.accounts, accountId, -payment.amount), movements: [mv, ...d.movements] };
          },
        );
        return payment.id;
      },
      undoCardPayment: (paymentId) => {
        const p = dataRef.current?.payments.find((x) => x.id === paymentId);
        if (!p) return;
        let mv: Movement | null = null;
        apply(
          (d) => {
            const card = d.cards.find((c) => c.id === p.cardId);
            mv = newMovement({ date: new Date(), type: "bill-payment", description: `Pagamento desfeito: fatura ${card?.name ?? ""}`, accountId: p.accountId, amount: p.amount });
            return { ...d, payments: d.payments.filter((x) => x.id !== paymentId), accounts: moveBalance(d.accounts, p.accountId, p.amount), movements: [mv, ...d.movements] };
          },
        );
      },

      /* ----- Contas ----- */
      addAccount: (account) => {
        const id = uid();
        apply(
          (d) => ({ ...d, accounts: [...d.accounts, { ...account, id }] }),
        );
        return id;
      },
      updateAccount: (id, patch) =>
        apply(
          (d) => ({ ...d, accounts: d.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)) }),
        ),
      setAccountArchived: (id, archived) =>
        apply(
          (d) => ({ ...d, accounts: d.accounts.map((a) => (a.id === id ? { ...a, archived } : a)) }),
        ),
      deleteAccount: (id) =>
        apply(
          (d) => ({
            ...d,
            accounts: d.accounts.filter((a) => a.id !== id),
            movements: d.movements.filter((m) => m.accountId !== id),
            cards: d.cards.map((c) => (c.payerAccountId === id ? { ...c, payerAccountId: "" } : c)),
          }),
        ),
      adjustBalance: (id, newBalance) => {
        const acc = dataRef.current?.accounts.find((a) => a.id === id);
        if (!acc) return;
        const delta = round2(newBalance - acc.balance);
        if (delta === 0) return;
        const mv = newMovement({ date: new Date(), type: "adjust", description: `Ajuste de saldo ${acc.name}`, accountId: id, amount: delta });
        apply(
          (d) => ({ ...d, accounts: moveBalance(d.accounts, id, delta), movements: [mv, ...d.movements] }),
        );
      },
      transfer: ({ fromId, toId, amount, date, note }) => {
        const cur = dataRef.current;
        if (!cur) return;
        const from = cur.accounts.find((a) => a.id === fromId)!;
        const to = cur.accounts.find((a) => a.id === toId)!;
        const desc = note?.trim() ? ` · ${note.trim()}` : "";
        const out = newMovement({ date, type: "transfer", description: `Transferência para ${to.name}${desc}`, accountId: fromId, amount: -round2(amount) });
        const inn = newMovement({ date, type: "transfer", description: `Transferência de ${from.name}${desc}`, accountId: toId, amount: round2(amount) });
        apply(
          (d) => ({ ...d, accounts: moveBalance(moveBalance(d.accounts, fromId, -amount), toId, amount), movements: [out, inn, ...d.movements] }),
        );
      },

      /* ----- Entradas previstas ----- */
      addIncome: (income) => {
        const item: ExpectedIncome = { ...income, id: uid() };
        apply(
          (d) => ({ ...d, incomes: [...d.incomes, item] }),
        );
        return item.id;
      },

      updateIncome: (id, patch) =>
        apply(
          (d) => ({ ...d, incomes: d.incomes.map((i) => (i.id === id ? { ...i, ...patch } : i)) }),
        ),
      deleteIncome: (id) =>
        apply(
          (d) => ({ ...d, incomes: d.incomes.filter((i) => i.id !== id) }),
        ),

      /* ----- Lançamentos ----- */
      addTransaction: (tx, opts) => {
        const cur = dataRef.current;
        if (!cur) return {};
        const item: Transaction = { ...tx, id: uid() };
        const marker = opts?.inBalance ? (item.cardId ? `infatura:${item.id}` : `nobal:${item.id}`) : null;
        const staged = { ...cur, transactions: sortTx([item, ...cur.transactions]), paidBills: marker ? [...cur.paidBills, marker] : cur.paidBills };
        const next = txEffect(staged, item, 1);
        if ("error" in next) return { error: next.error };
        apply(() => next);
        return { id: item.id };
      },
      updateTransaction: (id, tx, opts) => {
        const cur = dataRef.current;
        const old = cur?.transactions.find((t) => t.id === id);
        if (!cur || !old) return {};
        // 1) desfaz o efeito antigo (com os marcadores antigos)
        const reverted = txEffect(cur, old, -1);
        if ("error" in reverted) return { error: reverted.error };
        // 2) troca o lançamento e os marcadores
        const item: Transaction = { ...tx, id };
        const want = !!opts?.inBalance;
        let keys = reverted.paidBills.filter((k) => k !== `nobal:${id}` && k !== `infatura:${id}`);
        const incomeKey = keys.find((k) => k.startsWith("income:") && k.endsWith(`:${id}`));
        if (incomeKey) {
          // Salário confirmado no "Recebi": liga/desliga o "já estava no saldo" na própria chave.
          const base = incomeKey.replace(`:nobal:${id}`, `:${id}`);
          keys = keys.map((k) => (k === incomeKey ? (want && !item.cardId ? base.replace(`:${id}`, `:nobal:${id}`) : base) : k));
        } else if (want) {
          keys = [...keys, item.cardId ? `infatura:${id}` : `nobal:${id}`];
        }
        const staged = { ...reverted, paidBills: keys, transactions: sortTx(reverted.transactions.map((t) => (t.id === id ? item : t))) };
        // 3) aplica o efeito novo
        const next = txEffect(staged, item, 1);
        if ("error" in next) return { error: next.error };
        apply(() => next);
        return {};
      },
      deleteTransactions: (ids) => {
        const cur = dataRef.current;
        if (!cur) return;
        // Apagar uma compra apaga junto os reembolsos dela.
        const gone = cur.transactions.filter((t) => ids.includes(t.id) || (t.refundOf && ids.includes(t.refundOf)));
        if (!gone.length) return;
        ids = gone.map((t) => t.id);
        let d: FinanceData = cur;
        for (const t of gone) {
          const r = txEffect(d, t, -1);
          if (!("error" in r)) d = r;
        }
        // Remove os lançamentos e seus marcadores (salário apagado volta a ser "previsto").
        const goneSplits = d.splits.filter((x) => x.transactionId && ids.includes(x.transactionId)).map((x) => x.id);
        const next: FinanceData = {
          ...d,
          transactions: d.transactions.filter((t) => !ids.includes(t.id)),
          paidBills: d.paidBills.filter((k) => !gone.some((t) => k.endsWith(`:${t.id}`))),
          splits: d.splits.filter((x) => !goneSplits.includes(x.id)),
        };
        apply(
          () => next,
        );
      },
      setTransactionsCategory: (ids, categoryId) =>
        apply(
          (d) => ({ ...d, transactions: d.transactions.map((t) => (ids.includes(t.id) ? { ...t, categoryId } : t)) }),
        ),
      receiveIncome: ({ incomeId, amount, accountId, date, forMonth, alreadyInBalance }) => {
        const income = dataRef.current?.incomes.find((i) => i.id === incomeId);
        const tx: Transaction = { id: uid(), date, description: income?.name ?? "Entrada", amount: round2(amount), kind: "income", categoryId: "outros", accountId };
        // Chave: entrada + mês PREVISTO (não o dia em que caiu) + id do lançamento criado (para desfazer).
        // "Já estava no saldo": registra a entrada, mas não soma de novo no saldo.
        const key = `income:${incomeId}:${forMonth.getFullYear()}-${forMonth.getMonth()}:${alreadyInBalance ? "nobal:" : ""}${tx.id}`;
        const delta = alreadyInBalance ? 0 : tx.amount;
        apply(
          (d) => ({ ...d, transactions: sortTx([tx, ...d.transactions]), paidBills: [...d.paidBills, key], accounts: delta ? moveBalance(d.accounts, accountId, delta) : d.accounts }),
        );
        return key;
      },
      undoReceiveIncome: (key) => {
        const parts = key.split(":");
        const txId = parts[parts.length - 1];
        const noBal = parts.includes("nobal");
        const found = dataRef.current?.transactions.find((t) => t.id === txId);
        const tx = noBal ? undefined : found;
        apply(
          (d) => ({
            ...d,
            paidBills: d.paidBills.filter((k) => k !== key),
            transactions: d.transactions.filter((t) => t.id !== txId),
            accounts: tx?.accountId ? moveBalance(d.accounts, tx.accountId, -tx.amount) : d.accounts,
          }),
        );
      },

      /* ----- Saldo anterior ao app (cartões) ----- */
      applyOpening: (plan) =>
        apply(
          (d) => {
            const updates = new Map(plan.update.map((u) => [u.id, u.amount]));
            const kept = d.transactions
              .filter((t) => !plan.remove.includes(t.id))
              .map((t) => (updates.has(t.id) ? { ...t, amount: updates.get(t.id)! } : t));
            return { ...d, transactions: [...kept, ...plan.add].sort((a, b) => b.date.getTime() - a.date.getTime()) };
          },
        ),

      /* ----- Contas fixas ----- */
      addFixedBill: (bill) => {
        const item: FixedBill = { ...bill, id: uid(), createdAt: new Date() };
        apply(
          (d) => ({ ...d, fixedBills: [...d.fixedBills, item] }),
        );
        return item.id;
      },
      updateFixedBill: (id, patch) =>
        apply(
          (d) => ({ ...d, fixedBills: d.fixedBills.map((b) => (b.id === id ? { ...b, ...patch } : b)) }),
        ),
      deleteFixedBill: (id) =>
        apply(
          (d) => ({ ...d, fixedBills: d.fixedBills.filter((b) => b.id !== id) }),
        ),
      payFixedBill: ({ billId, forMonth, amount, date, accountId, cardId, inBalance }) => {
        const cur = dataRef.current;
        const bill = cur?.fixedBills.find((b) => b.id === billId);
        if (!cur || !bill) return {};
        const tx: Transaction = {
          id: uid(),
          date,
          description: bill.name,
          amount: round2(amount),
          kind: "expense",
          categoryId: bill.categoryId,
          ...(cardId ? { cardId } : { accountId: accountId ?? bill.accountId }),
        };
        const keys = [`${billKey(bill.id, forMonth)}:${tx.id}`, ...(inBalance ? [cardId ? `infatura:${tx.id}` : `nobal:${tx.id}`] : [])];
        const staged = { ...cur, transactions: sortTx([tx, ...cur.transactions]), paidBills: [...cur.paidBills, ...keys] };
        const next = txEffect(staged, tx, 1);
        if ("error" in next) return { error: next.error };
        apply(() => next);
        return {};
      },
      undoFixedBill: (key) => {
        const cur = dataRef.current;
        if (!cur?.paidBills.includes(key)) return;
        const parts = key.split(":");
        const txId = parts.length > 3 ? parts[parts.length - 1] : null;
        const tx = txId ? cur.transactions.find((t) => t.id === txId) : undefined;
        let d: FinanceData = cur;
        if (tx) {
          const r = txEffect(d, tx, -1);
          if (!("error" in r)) d = r;
        }
        const next: FinanceData = {
          ...d,
          transactions: tx ? d.transactions.filter((t) => t.id !== tx.id) : d.transactions,
          paidBills: d.paidBills.filter((k) => k !== key && !(tx && k.endsWith(`:${tx.id}`))),
        };
        apply(() => next);
      },
      launchAutoBills: (bills) => {
        const cur = dataRef.current;
        if (!cur || !bills.length) return;
        const txs: Transaction[] = [];
        const keys: string[] = [];
        for (const b of bills) {
          const due = dateIn(new Date().getFullYear(), new Date().getMonth(), b.dueDay);
          const tx: Transaction = { id: uid(), date: new Date(due.getFullYear(), due.getMonth(), due.getDate(), 12), description: b.name, amount: b.amount, kind: "expense", categoryId: b.categoryId, cardId: b.cardId };
          txs.push(tx);
          keys.push(`${billKey(b.id, due)}:${tx.id}`);
        }
        const next: FinanceData = { ...cur, transactions: sortTx([...txs, ...cur.transactions]), paidBills: [...cur.paidBills, ...keys] };
        apply(() => next);
      },

      /* ----- Parcelamentos ----- */
      addDebt: (bill, paidBefore) => {
        const cur = dataRef.current;
        const item: FixedBill = { ...bill, id: uid(), createdAt: new Date() };
        if (!cur) return item.id;
        // Parcelas pagas antes do cadastro: marcadas como pagas, sem lançamento (o banco já descontou).
        const keys = Array.from({ length: Math.min(paidBefore, item.installments ?? 0) }, (_, k) =>
          billKey(item.id, new Date(item.startDate!.getFullYear(), item.startDate!.getMonth() + k, 1)),
        );
        const next: FinanceData = { ...cur, fixedBills: [...cur.fixedBills, item], paidBills: [...cur.paidBills, ...keys] };
        apply(
          () => next,
        );
        return item.id;
      },
      updateDebt: (id, patch, paidBefore) => {
        const cur = dataRef.current;
        const old = cur?.fixedBills.find((b) => b.id === id);
        if (!cur || !old) return;
        const bill: FixedBill = { ...old, ...patch };
        let paidBills = cur.paidBills;
        if (paidBefore !== undefined && bill.startDate) {
          // Refaz só as marcas sem lançamento ("bill:<id>:<ano-mês>" puro); as pagas pelo app ficam.
          const bare = (k: string) => k.startsWith(`bill:${id}:`) && k.split(":").length === 3;
          const kept = paidBills.filter((k) => !bare(k));
          const want = Array.from({ length: Math.min(paidBefore, bill.installments ?? 0) }, (_, k) =>
            billKey(id, new Date(bill.startDate!.getFullYear(), bill.startDate!.getMonth() + k, 1)),
          ).filter((k) => !kept.some((x) => x.startsWith(`${k}:`)));
          paidBills = [...kept, ...want];
        }
        const next: FinanceData = { ...cur, fixedBills: cur.fixedBills.map((b) => (b.id === id ? bill : b)), paidBills };
        apply(
          () => next,
        );
      },
      payDebt: ({ billId, months, amount, date, accountId, inBalance }) => {
        const cur = dataRef.current;
        const bill = cur?.fixedBills.find((b) => b.id === billId);
        if (!cur || !bill || !months.length) return {};
        const n = (d: Date) => (d.getFullYear() - bill.startDate!.getFullYear()) * 12 + (d.getMonth() - bill.startDate!.getMonth()) + 1;
        const first = n(months[0]);
        const lastN = n(months[months.length - 1]);
        const which = months.length === 1 ? `${first}/${bill.installments}` : `${first} a ${lastN} de ${bill.installments}`;
        const tx: Transaction = {
          id: uid(),
          date,
          description: `${bill.name} · ${bill.person} (${which})`,
          amount: round2(amount),
          kind: "expense",
          categoryId: bill.categoryId,
          accountId,
        };
        const keys = [...months.map((mo) => `${billKey(bill.id, mo)}:${tx.id}`), ...(inBalance ? [`nobal:${tx.id}`] : [])];
        const staged = { ...cur, transactions: sortTx([tx, ...cur.transactions]), paidBills: [...cur.paidBills, ...keys] };
        const next = txEffect(staged, tx, 1);
        if ("error" in next) return { error: next.error };
        apply(() => next);
        return {};
      },
      anticipateInstallments: ({ txId, count, discount, date }) => {
        const cur = dataRef.current;
        const tx = cur?.transactions.find((t) => t.id === txId);
        if (!cur || !tx?.cardId || !tx.installments) return { error: "Compra não encontrada." };
        const total = tx.installments;
        const keep = total - count;
        const keptAmount = round2(splitEqually(tx.amount, total).slice(0, Math.max(0, keep)).reduce((s, p) => s + p, 0));
        const value = round2(tx.amount - keptAmount - discount);
        if (count < 1 || keep < 0) return { error: "Número de parcelas inválido." };
        if (value <= 0) return { error: "O desconto não pode ser maior que o valor das parcelas." };
        // As parcelas que ficam seguem iguais; as antecipadas viram uma compra à vista na fatura aberta.
        const extra: Transaction = {
          id: uid(),
          date,
          description: `${tx.description} · antecipação de ${count} ${count === 1 ? "parcela" : "parcelas"}`,
          amount: value,
          kind: "expense",
          categoryId: tx.categoryId,
          cardId: tx.cardId,
        };
        const kept: Transaction | null = keep > 0 ? { ...tx, amount: keptAmount, installments: keep > 1 ? keep : undefined } : null;
        const next: FinanceData = {
          ...cur,
          transactions: sortTx([extra, ...cur.transactions.flatMap((t) => (t.id === txId ? (kept ? [kept] : []) : [t]))]),
          paidBills: kept ? cur.paidBills : cur.paidBills.filter((k) => !k.endsWith(`:${txId}`)),
        };
        apply(() => next);
        return {};
      },

      /* ----- Dividir gastos ----- */
      addPerson: (name) => {
        const item = { id: uid(), name: name.trim() };
        apply(
          (d) => ({ ...d, people: [...d.people, item] }),
        );
        return item.id;
      },
      renamePerson: (id, name) =>
        apply(
          (d) => ({ ...d, people: d.people.map((p) => (p.id === id ? { ...p, name: name.trim() } : p)) }),
        ),
      deletePerson: (id) =>
        apply(
          (d) => ({
            ...d,
            people: d.people.filter((p) => p.id !== id),
            settlements: d.settlements.filter((x) => x.personId !== id),
            splitGroups: d.splitGroups.map((g) => ({ ...g, memberIds: g.memberIds.filter((m) => m !== id) })),
          }),
        ),
      saveGroup: (g) => {
        const item: SplitGroup = { ...g, id: g.id ?? uid() };
        apply(
          (d) => ({ ...d, splitGroups: g.id ? d.splitGroups.map((x) => (x.id === g.id ? item : x)) : [...d.splitGroups, item] }),
        );
        return item.id;
      },
      deleteGroup: (id) =>
        apply(
          (d) => ({ ...d, splitGroups: d.splitGroups.filter((g) => g.id !== id), splits: d.splits.map((x) => (x.groupId === id ? { ...x, groupId: undefined } : x)) }),
        ),
      saveSplit: (sp) => {
        const item: Split = { ...sp, id: sp.id ?? uid() };
        apply(
          (d) => ({ ...d, splits: [item, ...d.splits.filter((x) => x.id !== item.id)].sort((a, b) => b.date.getTime() - a.date.getTime()) }),
        );
        return item.id;
      },
      deleteSplit: (id) =>
        apply(
          (d) => ({ ...d, splits: d.splits.filter((x) => x.id !== id) }),
        ),
      setTxSplit: (txId, sp) => {
        const cur = dataRef.current;
        if (!cur) return;
        const old = cur.splits.find((x) => x.transactionId === txId);
        if (!sp) {
          if (!old) return;
          apply(
            (d) => ({ ...d, splits: d.splits.filter((x) => x.id !== old.id) }),
          );
          return;
        }
        const item: Split = { ...sp, id: old?.id ?? uid(), transactionId: txId };
        apply(
          (d) => ({ ...d, splits: [item, ...d.splits.filter((x) => x.id !== item.id)].sort((a, b) => b.date.getTime() - a.date.getTime()) }),
        );
      },
      settle: (p) => {
        const cur = dataRef.current;
        const item: Settlement = { ...p, id: uid(), amount: round2(p.amount) };
        if (!cur) return item.id;
        const name = cur.people.find((x) => x.id === p.personId)?.name ?? "";
        const moves = !!p.accountId && !p.inBalance;
        const mv: Movement | null = moves
          ? { id: item.id, date: p.date, type: "split", description: `${item.amount > 0 ? "Recebido de" : "Pago a"} ${name} · Dividir gastos`, accountId: p.accountId!, amount: item.amount }
          : null;
        apply(
          (d) => ({
            ...d,
            settlements: [item, ...d.settlements],
            movements: mv ? [mv, ...d.movements] : d.movements,
            accounts: mv ? moveBalance(d.accounts, mv.accountId, mv.amount) : d.accounts,
          }),
        );
        return item.id;
      },
      undoSettlement: (id) => {
        const cur = dataRef.current;
        const st = cur?.settlements.find((x) => x.id === id);
        if (!cur || !st) return;
        const mv = cur.movements.find((m) => m.id === id);
        apply(
          (d) => ({
            ...d,
            settlements: d.settlements.filter((x) => x.id !== id),
            movements: d.movements.filter((m) => m.id !== id),
            accounts: mv ? moveBalance(d.accounts, mv.accountId, -mv.amount) : d.accounts,
          }),
        );
      },

      /* ----- Investimentos ----- */
      saveInvestment: (inv) => {
        const item: Investment = { ...inv, id: inv.id ?? uid(), createdAt: inv.createdAt ?? new Date() };
        apply(
          (d) => ({ ...d, investments: inv.id ? d.investments.map((x) => (x.id === inv.id ? item : x)) : [...d.investments, item] }),
        );
        return item.id;
      },
      deleteInvestment: (id) =>
        apply(
          (d) => ({ ...d, investments: d.investments.filter((x) => x.id !== id), investmentEvents: d.investmentEvents.filter((e) => e.investmentId !== id) }),
        ),
      investEvent: (e, opts) => {
        const cur = dataRef.current;
        const ev: InvestmentEvent = { ...e, id: uid(), amount: round2(e.amount) };
        if (!cur) return ev.id;
        const inv = cur.investments.find((x) => x.id === e.investmentId);
        const flows = e.kind !== "valor" && !!e.accountId && !e.inBalance;
        const signed = e.kind === "aporte" ? -ev.amount : ev.amount;
        const mv: Movement | null = flows
          ? { id: ev.id, date: e.date, type: "investment", description: `${e.kind === "aporte" ? "Aporte em" : "Resgate de"} ${inv?.name ?? "investimento"}`, accountId: e.accountId!, amount: signed }
          : null;
        // Investimento ligado a uma meta: aporte (e resgate) também contam na meta.
        const contrib: GoalContribution | null =
          inv?.goalId && e.kind !== "valor" && cur.goals.some((g) => g.id === inv.goalId)
            ? { id: ev.id, goalId: inv.goalId, amount: e.kind === "aporte" ? ev.amount : -ev.amount, date: e.date, note: `${e.kind === "aporte" ? "Aporte" : "Resgate"}: ${inv.name}` }
            : null;
        apply(
          (d) => ({
            ...d,
            investmentEvents: [...d.investmentEvents, ev],
            investments: opts?.close ? d.investments.map((x) => (x.id === e.investmentId ? { ...x, closed: true } : x)) : d.investments,
            movements: mv ? [mv, ...d.movements] : d.movements,
            accounts: mv ? moveBalance(d.accounts, mv.accountId, mv.amount) : d.accounts,
            contributions: contrib ? [contrib, ...d.contributions] : d.contributions,
          }),
        );
        return ev.id;
      },
      undoInvestEvent: (id) => {
        const cur = dataRef.current;
        const ev = cur?.investmentEvents.find((x) => x.id === id);
        if (!cur || !ev) return;
        const mv = cur.movements.find((m) => m.id === id);
        apply(
          (d) => ({
            ...d,
            investmentEvents: d.investmentEvents.filter((x) => x.id !== id),
            investments: d.investments.map((x) => (x.id === ev.investmentId && ev.kind === "resgate" ? { ...x, closed: false } : x)),
            movements: d.movements.filter((m) => m.id !== id),
            accounts: mv ? moveBalance(d.accounts, mv.accountId, -mv.amount) : d.accounts,
            contributions: d.contributions.filter((c) => c.id !== id),
          }),
        );
      },

      /* ----- Categorias ----- */
      saveCategory: (c) =>
        apply(
          (d) => ({ ...d, categories: [...d.categories.filter((x) => x.id !== c.id), c] }),
        ),
      deleteCategory: (id, moveTo) =>
        apply(
          (d) => ({
            ...d,
            categories: d.categories.filter((x) => x.id !== id),
            transactions: d.transactions.map((t) => (t.categoryId === id ? { ...t, categoryId: moveTo } : t)),
            fixedBills: d.fixedBills.map((b) => (b.categoryId === id ? { ...b, categoryId: moveTo } : b)),
            splits: d.splits.map((x) => (x.categoryId === id ? { ...x, categoryId: moveTo } : x)),
            budgets: d.budgets.filter((b) => b.key !== id),
          }),
        ),

      /* ----- Orçamentos e metas ----- */
      setBudget: (key, amount) =>
        apply(
          (d) => ({ ...d, budgets: amount ? [...d.budgets.filter((b) => b.key !== key), { key, amount: round2(amount) }] : d.budgets.filter((b) => b.key !== key) }),
        ),
      setBudgets: (items) =>
        apply(
          (d) => ({ ...d, budgets: [...d.budgets.filter((b) => !items.some((i) => i.key === b.key)), ...items.map((i) => ({ key: i.key, amount: round2(i.amount) }))] }),
        ),
      addGoal: (goal) => {
        const item: Goal = { ...goal, id: uid(), createdAt: new Date() };
        apply(
          (d) => ({ ...d, goals: [...d.goals, item] }),
        );
        return item.id;
      },
      updateGoal: (id, patch) =>
        apply(
          (d) => ({ ...d, goals: d.goals.map((g) => (g.id === id ? { ...g, ...patch } : g)) }),
        ),
      deleteGoal: (id) =>
        apply(
          (d) => ({ ...d, goals: d.goals.filter((g) => g.id !== id), contributions: d.contributions.filter((c) => c.goalId !== id) }),
        ),
      addContribution: (c) => {
        const item: GoalContribution = { ...c, id: uid(), amount: round2(c.amount) };
        apply(
          (d) => ({ ...d, contributions: [item, ...d.contributions] }),
        );
        return item.id;
      },
      deleteContribution: (id) =>
        apply(
          (d) => ({ ...d, contributions: d.contributions.filter((c) => c.id !== id) }),
        ),
    };
  }, []);

  // Assinaturas no cartão com lançamento automático: entram na fatura no dia do vencimento.
  React.useEffect(() => {
    if (!data || !now) return;
    const due = autoLaunchDue(data, now).filter((b) => !launchedRef.current.has(`${b.id}:${now.getFullYear()}-${now.getMonth()}`));
    if (!due.length) return;
    due.forEach((b) => launchedRef.current.add(`${b.id}:${now.getFullYear()}-${now.getMonth()}`));
    actions.launchAutoBills(due);
  }, [data, now, actions]);

  const value = React.useMemo<FinanceStore>(
    () => ({
      data,
      resetDemo: () => {
        launchedRef.current.clear();
        setEdited(null);
      },
      actions,
    }),
    [data, actions],
  );
  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinanceStore() {
  const ctx = React.useContext(FinanceContext);
  if (!ctx) throw new Error("useFinanceStore precisa estar dentro de FinanceProvider");
  return ctx;
}
