import type { CategoryId, CategorySetting } from "@/lib/categories";

export type BankId =
  | "bradesco"
  | "mercadopago"
  | "itau"
  | "nubank"
  | "inter"
  | "c6"
  | "santander"
  | "caixa"
  | "bb"
  | "outro";

export type AccountType = "corrente" | "poupanca" | "digital";

export type Account = {
  id: string;
  name: string;
  bank: BankId;
  type: AccountType;
  balance: number;
  /** Cor escolhida quando o banco é "Personalizado". */
  color?: string;
  archived?: boolean;
};

export type CardBrand = "Visa" | "Mastercard" | "Elo" | "American Express" | "Hipercard";

export type CreditCard = {
  id: string;
  name: string;
  bank: BankId;
  brand: CardBrand;
  tier?: string;
  /** Só os 4 últimos dígitos, opcional. Nunca o número completo. */
  last4?: string;
  limit: number;
  /** Dia em que a fatura fecha. Compras depois desse dia vão para a fatura seguinte. */
  closingDay: number;
  /** Dia em que a fatura vence (no mês seguinte ao fechamento). */
  dueDay: number;
  /** Conta que paga a fatura por padrão. */
  payerAccountId: string;
  color?: string;
  archived?: boolean;
};

/**
 * Um gasto, uma entrada ou um reembolso. Compras parceladas no cartão guardam o valor TOTAL e o número de parcelas.
 * Reembolso ("refund"): no cartão vira crédito na fatura aberta; na conta soma no saldo. Desconta do gasto da
 * categoria (a não ser "anterior": compra antiga, fora do app, que não muda nenhuma categoria).
 */
export type Transaction = {
  id: string;
  date: Date;
  description: string;
  amount: number;
  kind: "expense" | "income" | "refund";
  categoryId: CategoryId;
  accountId?: string;
  cardId?: string;
  installments?: number;
  /** Reembolso: compra do app que foi reembolsada. */
  refundOf?: string;
  /** Reembolso de compra parcelada que cancela as parcelas a partir desta (não vira crédito na fatura). */
  cancelFrom?: number;
};

export type FixedBill = {
  id: string;
  name: string;
  /** Valor fixo, ou a estimativa quando o valor muda todo mês. */
  amount: number;
  dueDay: number;
  categoryId: CategoryId;
  /** Conta que paga (vazio quando é paga no cartão). */
  accountId: string;
  /** Paga no cartão (assinaturas). */
  cardId?: string;
  /** Valor muda todo mês (luz, água): ao pagar, o app pede o valor real. */
  variable?: boolean;
  /** No cartão: lança sozinho na fatura no dia do vencimento. */
  autoLaunch?: boolean;
  /** Último mês em que vale (dia 1 desse mês). */
  endDate?: Date;
  paused?: boolean;
  /** Quando foi cadastrada (o lançamento automático só vale daí em diante). */
  createdAt?: Date;
  /**
   * Parcelamento com outra pessoa (ex.: compra no cartão de alguém, paga todo mês para ela).
   * Quando há `person`, a conta é uma dívida em `installments` parcelas de `amount`, a partir de `startDate`.
   */
  person?: string;
  installments?: number;
  /** Mês da 1ª parcela (dia 1). */
  startDate?: Date;
};

export type ExpectedIncome = {
  id: string;
  name: string;
  amount: number;
  day: number;
  accountId: string;
};

/** Pagamento (total ou parcial) de uma fatura de cartão. */
export type BillPayment = {
  id: string;
  cardId: string;
  /** Vencimento da fatura paga (início do dia, em milissegundos). */
  due: number;
  amount: number;
  accountId: string;
  date: Date;
};

/** Movimentação de conta que não é gasto: pagamento de fatura, transferência, ajuste de saldo. */
export type Movement = {
  id: string;
  date: Date;
  type: "bill-payment" | "transfer" | "adjust" | "fixed-bill" | "split" | "investment";
  description: string;
  accountId: string;
  /** Positivo entra na conta, negativo sai. */
  amount: number;
};

/** Limite mensal: key = categoria, "total" (teto do mês) ou "saving" (meta de economia mensal). */
export type Budget = { key: string; amount: number };

export type Goal = {
  id: string;
  name: string;
  target: number;
  deadline?: Date;
  color: string;
  done?: boolean;
  createdAt?: Date;
};

/* ---------- Dividir gastos ---------- */

/** Pessoa com quem você divide (só o nome; ela não usa o app). */
export type Person = { id: string; name: string };

export type SplitGroup = { id: string; name: string; memberIds: string[] };

/** Parte de cada um numa divisão. personId null = você. */
export type SplitShare = { personId: string | null; amount: number };

/**
 * Uma divisão. payerId null = você pagou (os outros te devem a parte deles);
 * payerId = pessoa: ela pagou (você deve a sua parte a ela).
 * transactionId: o lançamento do app (quando você pagou e lançou) — aí só a sua parte conta como gasto.
 */
export type Split = {
  id: string;
  date: Date;
  description: string;
  total: number;
  payerId: string | null;
  shares: SplitShare[];
  groupId?: string;
  transactionId?: string;
  categoryId: CategoryId;
};

/** Acerto com uma pessoa: positivo = ela te pagou; negativo = você pagou a ela. */
export type Settlement = { id: string; personId: string; amount: number; date: Date; accountId?: string; inBalance?: boolean; note?: string };

/* ---------- Investimentos ---------- */

export type InvestmentType = "renda_fixa" | "poupanca" | "acoes" | "fiis" | "fundos" | "cripto" | "previdencia" | "outros";

export type Investment = {
  id: string;
  name: string;
  type: InvestmentType;
  institution?: string;
  /** Renda fixa pós-fixada: % do CDI (ex.: 110). Com ele, o app estima o rendimento. */
  cdiPct?: number;
  /** Pode resgatar a qualquer dia: conta como reserva de emergência. */
  liquidity?: boolean;
  maturity?: Date;
  goalId?: string;
  closed?: boolean;
  createdAt?: Date;
};

/** aporte/resgate: dinheiro entrando ou saindo; valor: "quanto vale hoje" informado por você. */
export type InvestmentEvent = { id: string; investmentId: string; date: Date; kind: "aporte" | "resgate" | "valor"; amount: number; accountId?: string; inBalance?: boolean };

export type GoalContribution = { id: string; goalId: string; amount: number; date: Date; note?: string };

export type FinanceData = {
  accounts: Account[];
  /** A ordem do array é a ordem escolhida pelo usuário (vale também para a tela inicial). */
  cards: CreditCard[];
  transactions: Transaction[];
  fixedBills: FixedBill[];
  incomes: ExpectedIncome[];
  payments: BillPayment[];
  movements: Movement[];
  /** Contas fixas marcadas como pagas antes do vencimento (chave conta+mês). */
  paidBills: string[];
  budgets: Budget[];
  goals: Goal[];
  contributions: GoalContribution[];
  people: Person[];
  splitGroups: SplitGroup[];
  splits: Split[];
  settlements: Settlement[];
  /** Ajustes das categorias (renomear, ícone, esconder) e as criadas pelo usuário. */
  categories: CategorySetting[];
  investments: Investment[];
  investmentEvents: InvestmentEvent[];
};
