// DADOS FICTÍCIOS da demonstração: nomes, bancos, datas e valores são inventados.
// Gerados a partir da data de hoje, para o mês atual e os anteriores sempre terem movimento.
import type { CategoryId } from "@/lib/categories";
import { cardCharges, startOfDay } from "./calc";
import type { FinanceData, Transaction } from "./types";

function seeded(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Template = { description: string; categoryId: CategoryId; min: number; max: number; weight: number };

const DAILY: Template[] = [
  { description: "Mercado", categoryId: "alimentacao", min: 60, max: 190, weight: 4 },
  { description: "iFood", categoryId: "alimentacao", min: 35, max: 95, weight: 5 },
  { description: "Padaria", categoryId: "alimentacao", min: 12, max: 40, weight: 3 },
  { description: "Restaurante", categoryId: "alimentacao", min: 50, max: 160, weight: 2 },
  { description: "Uber", categoryId: "transporte", min: 14, max: 48, weight: 4 },
  { description: "Posto de gasolina", categoryId: "transporte", min: 120, max: 240, weight: 1 },
  { description: "Amazon", categoryId: "compras", min: 40, max: 220, weight: 2 },
  { description: "Shopee", categoryId: "compras", min: 25, max: 130, weight: 2 },
  { description: "Cinema", categoryId: "lazer", min: 40, max: 90, weight: 1 },
  { description: "Bar com amigos", categoryId: "lazer", min: 60, max: 180, weight: 1 },
  { description: "Farmácia", categoryId: "saude", min: 25, max: 120, weight: 1 },
  { description: "Presente", categoryId: "outros", min: 50, max: 150, weight: 1 },
];

const pick = (rand: () => number) => {
  const total = DAILY.reduce((s, t) => s + t.weight, 0);
  let r = rand() * total;
  for (const t of DAILY) if ((r -= t.weight) < 0) return t;
  return DAILY[0];
};

const round = (n: number) => Math.round(n * 100) / 100;

/** Meses com movimento: do mais antigo até o atual (0). */
const MONTHS_BACK = [7, 6, 5, 4, 3, 2, 1, 0];

export function buildSampleData(now: Date): FinanceData {
  const rand = seeded(now.getFullYear() * 100 + now.getMonth());
  const y = now.getFullYear();
  const m = now.getMonth();
  const transactions: Transaction[] = [];
  let id = 0;
  const add = (t: Omit<Transaction, "id">) => transactions.push({ ...t, id: `t${++id}` });

  const payWith = () => {
    const r = rand();
    if (r < 0.45) return { cardId: "roxo" };
    if (r < 0.8) return { cardId: "azul" };
    return { accountId: r < 0.92 ? "conta1" : "conta2" };
  };

  // Gastos do dia a dia: os meses anteriores inteiros e o mês atual até hoje.
  for (const month of MONTHS_BACK.map((k) => m - k)) {
    const year = y;
    const lastDay = month === m ? now.getDate() : new Date(y, month + 1, 0).getDate();
    for (let day = 1; day <= lastDay; day++) {
      const r = rand();
      const count = r < 0.4 ? 0 : r < 0.9 ? 1 : 2;
      for (let i = 0; i < count; i++) {
        const t = pick(rand);
        add({
          date: new Date(year, month, day, 9 + Math.floor(rand() * 12), Math.floor(rand() * 60)),
          description: t.description,
          amount: round(t.min + rand() * (t.max - t.min)),
          kind: "expense",
          categoryId: t.categoryId,
          ...payWith(),
        });
      }
    }
  }

  // Assinaturas no cartão, todo mês.
  for (const month of MONTHS_BACK.map((k) => m - k)) {
    const subs = [
      { description: "Netflix", amount: 44.9, day: 8, cardId: "azul" },
      { description: "Spotify", amount: 21.9, day: 12, cardId: "roxo" },
      { description: "iCloud", amount: 9.9, day: 15, cardId: "azul" },
    ];
    for (const s of subs) {
      const date = new Date(y, month, s.day, 6);
      if (date <= now) add({ date, description: s.description, amount: s.amount, kind: "expense", categoryId: "assinaturas", cardId: s.cardId });
    }
  }

  // Compras parceladas (valor total; as parcelas caem nas faturas seguintes).
  add({ date: new Date(y, m - 7, 14), description: "Notebook", amount: 4950, kind: "expense", categoryId: "compras", cardId: "roxo", installments: 12 });
  add({ date: new Date(y, m - 2, 3), description: "Geladeira", amount: 2898, kind: "expense", categoryId: "compras", cardId: "azul", installments: 6 });
  add({ date: new Date(y, m - 1, 20), description: "Passagem aérea", amount: 1120, kind: "expense", categoryId: "lazer", cardId: "roxo", installments: 4 });
  add({ date: new Date(y, m, Math.max(1, now.getDate() - 2), 15), description: "Tênis de corrida", amount: 699.9, kind: "expense", categoryId: "compras", cardId: "azul", installments: 3 });

  // Entradas já recebidas (marcadas como "Recebi").
  const receivedKeys: string[] = [];
  for (const month of MONTHS_BACK.map((k) => m - k)) {
    const date = new Date(y, month, 7, 8);
    if (date <= now) {
      add({ date, description: "Salário", amount: 7400, kind: "income", categoryId: "outros", accountId: "conta1" });
      receivedKeys.push(`income:salario:${date.getFullYear()}-${date.getMonth()}:t${id}`);
    }
  }

  const fixedBills = [
    { id: "aluguel", name: "Aluguel", amount: 1600, dueDay: 8, categoryId: "contas" as const, accountId: "conta1" },
    { id: "condominio", name: "Condomínio", amount: 390, dueDay: 8, categoryId: "contas" as const, accountId: "conta1" },
    { id: "luz", name: "Conta de luz", amount: 164.3, dueDay: 16, categoryId: "contas" as const, accountId: "conta3", variable: true },
    { id: "internet", name: "Internet", amount: 109.9, dueDay: 21, categoryId: "contas" as const, accountId: "conta3" },
    { id: "celular", name: "Plano de celular", amount: 54.9, dueDay: 24, categoryId: "contas" as const, accountId: "conta2" },
    { id: "academia", name: "Academia", amount: 119.9, dueDay: 27, categoryId: "saude" as const, accountId: "conta2" },
  ];

  // Contas fixas já pagas viram lançamentos (debitadas da conta) + registro de "paga" no mês.
  const paidBillKeys: string[] = [];
  for (const month of MONTHS_BACK.map((k) => m - k)) {
    for (const b of fixedBills) {
      const date = new Date(y, month, b.dueDay, 7);
      if (date <= now) {
        add({ date, description: b.name, amount: b.amount, kind: "expense", categoryId: b.categoryId, accountId: b.accountId });
        paidBillKeys.push(`bill:${b.id}:${date.getFullYear()}-${date.getMonth()}:t${id}`);
      }
    }
  }

  // Dividir gastos: jantar a dois, viagem em grupo e um fone comprado para um amigo no seu cartão.
  const day = (back: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - back, 20);
  add({ date: day(2), description: "Jantar no restaurante", amount: 236, kind: "expense", categoryId: "alimentacao", cardId: "roxo" });
  const jantarId = `t${id}`;
  add({ date: day(20), description: "Hotel em Lisboa", amount: 1800, kind: "expense", categoryId: "lazer", cardId: "azul" });
  const hotelId = `t${id}`;
  add({ date: day(25), description: "Fone para o Téo", amount: 1200, kind: "expense", categoryId: "compras", cardId: "azul", installments: 6 });
  // Reembolsos: parte do tênis voltou como crédito no cartão; uma compra antiga, fora do app, voltou na conta.
  const tenis = transactions.find((t) => t.description === "Tênis de corrida");
  if (tenis) add({ date: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 10), description: tenis.description, amount: 150, kind: "refund", categoryId: tenis.categoryId, cardId: tenis.cardId, refundOf: tenis.id });
  add({ date: day(6), description: "Cadeira de escritório devolvida", amount: 420, kind: "refund", categoryId: "anterior", accountId: "conta3" });

  const foneId = `t${id}`;

  // Parcelamento com outra pessoa (videogame no cartão de um amigo) e um financiamento com data de fim.
  const extraBills: FinanceData["fixedBills"] = [
    { id: "videogame", name: "Videogame", person: "Otávio", amount: 320, installments: 10, startDate: new Date(y, m - 3, 1), endDate: new Date(y, m + 6, 1), dueDay: 15, categoryId: "lazer", accountId: "conta1" },
    { id: "carro", name: "Financiamento do carro", amount: 760, dueDay: 14, categoryId: "transporte", accountId: "conta1", endDate: new Date(y + 1, m + 2, 1), createdAt: new Date(y, m - 6, 1) },
  ];
  for (let k = 3; k >= 1; k--) paidBillKeys.push(`bill:videogame:${new Date(y, m - k, 1).getFullYear()}-${new Date(y, m - k, 1).getMonth()}`);

  const data: FinanceData = {
    accounts: [
      { id: "conta1", name: "Nubank", bank: "nubank", type: "digital", balance: 7315.4 },
      { id: "conta2", name: "Inter", bank: "inter", type: "digital", balance: 1460.8 },
      { id: "conta3", name: "Caixa", bank: "caixa", type: "corrente", balance: 1930.25 },
    ],
    cards: [
      { id: "roxo", name: "Nubank Gold", bank: "nubank", brand: "Mastercard", tier: "Gold", limit: 14000, closingDay: 18, dueDay: 25, payerAccountId: "conta1" },
      { id: "azul", name: "Caixa Elo", bank: "caixa", brand: "Elo", limit: 10000, closingDay: 5, dueDay: 12, payerAccountId: "conta3" },
    ],
    transactions: transactions.sort((a, b) => b.date.getTime() - a.date.getTime()),
    fixedBills: [...fixedBills, ...extraBills],
    incomes: [{ id: "salario", name: "Salário", amount: 7400, day: 7, accountId: "conta1" }],
    payments: [],
    movements: [],
    paidBills: [...receivedKeys, ...paidBillKeys],
    budgets: [
      { key: "alimentacao", amount: 1300 },
      { key: "transporte", amount: 450 },
      { key: "lazer", amount: 500 },
      { key: "compras", amount: 800 },
      { key: "total", amount: 6500 },
      { key: "saving", amount: 1000 },
    ],
    goals: [
      { id: "g-viagem", name: "Viagem para Portugal", target: 12000, deadline: new Date(y + 1, 6, 1), color: "#3987e5", createdAt: new Date(y, m - 4, 1) },
      { id: "g-reserva", name: "Reserva de emergência", target: 30000, color: "#0ca30c", createdAt: new Date(y, m - 8, 1) },
    ],
    people: [],
    splitGroups: [],
    splits: [],
    settlements: [],
    categories: [],
    investments: [],
    investmentEvents: [],
    contributions: [
      { id: "c1", goalId: "g-viagem", amount: 1500, date: new Date(y, m - 3, 6) },
      { id: "c2", goalId: "g-viagem", amount: 1200, date: new Date(y, m - 2, 6) },
      { id: "c3", goalId: "g-viagem", amount: 1000, date: new Date(y, m - 1, 6) },
      { id: "c4", goalId: "g-reserva", amount: 8000, date: new Date(y, m - 7, 10) },
      { id: "c5", goalId: "g-reserva", amount: 2500, date: new Date(y, m - 1, 10) },
    ],
  };

  data.people = [
    { id: "p-marina", name: "Marina" },
    { id: "p-lia", name: "Lia" },
    { id: "p-teo", name: "Téo" },
  ];
  data.splitGroups = [{ id: "g-portugal", name: "Viagem Portugal", memberIds: ["p-lia", "p-teo"] }];
  data.splits = [
    { id: "s1", date: day(2), description: "Jantar no restaurante", total: 236, payerId: null, shares: [{ personId: null, amount: 118 }, { personId: "p-marina", amount: 118 }], transactionId: jantarId, categoryId: "alimentacao" },
    { id: "s2", date: day(20), description: "Hotel em Lisboa", total: 1800, payerId: null, shares: [{ personId: null, amount: 600 }, { personId: "p-lia", amount: 600 }, { personId: "p-teo", amount: 600 }], groupId: "g-portugal", transactionId: hotelId, categoryId: "lazer" },
    { id: "s3", date: day(18), description: "Passeio em Sintra", total: 750, payerId: "p-lia", shares: [{ personId: null, amount: 250 }, { personId: "p-lia", amount: 250 }, { personId: "p-teo", amount: 250 }], groupId: "g-portugal", categoryId: "lazer" },
    { id: "s4", date: day(25), description: "Fone para o Téo", total: 1200, payerId: null, shares: [{ personId: "p-teo", amount: 1200 }], transactionId: foneId, categoryId: "compras" },
  ];
  data.settlements = [{ id: "st1", personId: "p-lia", amount: 200, date: day(10), accountId: "conta3", inBalance: true }];

  // Investimentos: CDB com liquidez diária (reserva), Tesouro, ações, FII, poupança e um CDB vencendo.
  const at = (back: number, d = 10) => new Date(now.getFullYear(), now.getMonth() - back, d, 10);
  data.investments = [
    { id: "i-cdb", name: "CDB liquidez diária", type: "renda_fixa", institution: "Inter", cdiPct: 105, liquidity: true },
    { id: "i-ipca", name: "Tesouro IPCA+ 2035", type: "renda_fixa", institution: "Tesouro Direto", maturity: new Date(2035, 4, 15) },
    { id: "i-acoes", name: "Carteira de ações", type: "acoes", institution: "XP" },
    { id: "i-fii", name: "Fundos imobiliários", type: "fiis", institution: "XP" },
    { id: "i-poup", name: "Poupança", type: "poupanca", institution: "Caixa", liquidity: true },
    { id: "i-cdb2", name: "CDB 2 anos", type: "renda_fixa", institution: "Santander", cdiPct: 100, maturity: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 20) },
  ];
  data.investmentEvents = [
    { id: "e1", investmentId: "i-cdb", date: at(9), kind: "aporte", amount: 6000 },
    { id: "e2", investmentId: "i-cdb", date: at(5), kind: "aporte", amount: 2000 },
    { id: "e3", investmentId: "i-cdb", date: at(1), kind: "aporte", amount: 1500 },
    { id: "e4", investmentId: "i-ipca", date: at(10), kind: "aporte", amount: 5000 },
    { id: "e5", investmentId: "i-ipca", date: at(1, 28), kind: "valor", amount: 5480 },
    { id: "e6", investmentId: "i-acoes", date: at(8), kind: "aporte", amount: 3000 },
    { id: "e7", investmentId: "i-acoes", date: at(4), kind: "aporte", amount: 1000 },
    { id: "e8", investmentId: "i-acoes", date: at(2, 28), kind: "valor", amount: 4180 },
    { id: "e9", investmentId: "i-acoes", date: at(0, 1), kind: "valor", amount: 4350 },
    { id: "e10", investmentId: "i-fii", date: at(5), kind: "aporte", amount: 1500 },
    { id: "e11", investmentId: "i-fii", date: at(1, 20), kind: "valor", amount: 1540 },
    { id: "e12", investmentId: "i-poup", date: at(12), kind: "aporte", amount: 1200 },
    { id: "e13", investmentId: "i-cdb2", date: at(11), kind: "aporte", amount: 3000 },
  ].sort((a, b) => a.date.getTime() - b.date.getTime()) as FinanceData["investmentEvents"];

  // Histórico: faturas que já venceram foram pagas no dia do vencimento (o saldo atual já considera isso).
  const today = startOfDay(now);
  const charges = cardCharges(data);
  for (const card of data.cards) {
    const dues = new Map<number, number>();
    for (const c of charges.filter((x) => x.cardId === card.id && x.due < today)) {
      const t = startOfDay(c.due).getTime();
      dues.set(t, (dues.get(t) ?? 0) + c.amount);
    }
    for (const [due, amount] of dues) {
      data.payments.push({ id: `p-${card.id}-${due}`, cardId: card.id, due, amount: round(amount), accountId: card.payerAccountId, date: new Date(due) });
    }
  }
  return data;
}
