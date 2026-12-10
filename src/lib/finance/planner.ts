// "Plano do seu dinheiro": ordem de prioridades e quanto guardar. Conteúdo educativo, não é recomendação de investimento.
import { cardSummaries, goalProgress, monthSpending } from "./calc";
import { debtPlans } from "./installments";
import { investmentRows, portfolioSummary } from "./investing";
import { monthIncome } from "./reports";
import { owedToPeople } from "./splits";
import type { FinanceData } from "./types";

const round2 = (n: number) => Math.round(n * 100) / 100;
const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

export const RESERVE_MONTHS = 6;
/** Parte da sobra sugerida para guardar (o resto fica de folga para imprevistos). */
export const SAVE_SHARE = 0.8;

export type PlanStep = {
  key: "dividas" | "reserva" | "metas" | "longo";
  title: string;
  done: boolean;
  /** Quanto do valor mensal vai para este passo. */
  alloc: number;
  lines: string[];
  /** Explicação educativa (por que, que tipo de aplicação combina). */
  why: string;
  progress?: { have: number; target: number };
  goals?: { id: string; name: string; perMonth: number; color: string }[];
};

export function moneyPlan(data: FinanceData, now: Date, cdi: number, monthlyOverride?: number | null) {
  // Últimos 3 meses completos com movimento: base para custo de vida e sobra.
  const months: { y: number; m: number }[] = [];
  for (let k = 1; k <= 6 && months.length < 3; k++) {
    const d = new Date(now.getFullYear(), now.getMonth() - k, 1);
    if (monthSpending(data, d.getFullYear(), d.getMonth()).length) months.push({ y: d.getFullYear(), m: d.getMonth() });
  }
  const fixedIncome = sum(data.incomes.map((i) => i.amount));
  const fixedBills = sum(data.fixedBills.filter((b) => !b.paused && !b.person && (!b.endDate || b.endDate >= now)).map((b) => b.amount));
  const avgSpend = months.length ? sum(months.map(({ y, m }) => sum(monthSpending(data, y, m).map((e) => e.amount)))) / months.length : 0;
  const avgIncome = months.length ? sum(months.map(({ y, m }) => monthIncome(data, y, m) || fixedIncome)) / months.length : fixedIncome;
  const costOfLiving = round2(Math.max(avgSpend, fixedBills));
  const surplus = round2(avgIncome - (months.length ? avgSpend : costOfLiving));
  const suggested = Math.max(0, Math.floor((surplus * SAVE_SHARE) / 10) * 10);
  const monthly = monthlyOverride ?? suggested;

  const rows = investmentRows(data, now, cdi);
  const port = portfolioSummary(rows);

  // 1. Dívidas: faturas vencidas, o que deve a pessoas, parcelas atrasadas com pessoas.
  const overdueBills = cardSummaries(data, now).flatMap((s) => s.overdue.map((b) => ({ name: `Fatura ${s.card.name}`, amount: b.remaining })));
  const owedPeople = owedToPeople(data, now);
  const lateDebts = debtPlans(data, now).filter((d) => d.late);
  const lateDebtAmount = sum(lateDebts.map((d) => d.parcels.filter((p) => !p.paidKey && p.due < now).length * d.parcel));
  const urgent = round2(sum(overdueBills.map((b) => b.amount)) + owedPeople + lateDebtAmount);
  let left = monthly;
  const steps: PlanStep[] = [];
  const debtAlloc = Math.min(left, urgent);
  left -= debtAlloc;
  steps.push({
    key: "dividas",
    title: "Dívidas primeiro",
    done: urgent <= 0,
    alloc: round2(debtAlloc),
    lines:
      urgent > 0
        ? [
            ...overdueBills.map((b) => `${b.name} vencida: R$ ${b.amount.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`),
            ...(owedPeople > 0 ? [`Você deve R$ ${owedPeople.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} a pessoas (Dividir gastos)`] : []),
            ...lateDebts.map((d) => `Parcela atrasada: ${d.bill.name} · ${d.bill.person}`),
          ]
        : ["Nenhuma dívida atrasada. Parcelamentos em dia não atrapalham o plano."],
    why: "Juro de cartão atrasado e do rotativo passa fácil de 10% ao mês; nenhuma aplicação comum rende isso. Quitar primeiro é o investimento que mais \"rende\".",
  });

  // 2. Reserva de emergência.
  const reserveTarget = round2(costOfLiving * RESERVE_MONTHS);
  const reserveHave = port.liquid;
  const reserveMissing = Math.max(0, round2(reserveTarget - reserveHave));
  const goals = data.goals
    .filter((g) => !g.done && g.deadline)
    .map((g) => ({ g, p: goalProgress(data, g.id, now) }))
    .filter((x) => x.p.remaining > 0 && x.p.perMonth);
  const goalNeed = sum(goals.map((x) => x.p.perMonth ?? 0));
  // Com metas no prazo, a reserva fica com até 70% do mês para as metas não pararem.
  const reserveCap = goals.length ? left * 0.7 : left;
  let reserveAlloc = Math.min(reserveMissing, reserveCap);
  left -= reserveAlloc;
  const monthsToReserve = reserveMissing > 0 && reserveAlloc > 0 ? Math.ceil(reserveMissing / reserveAlloc) : null;

  // 3. Metas com prazo.
  const goalAlloc = Math.min(left, goalNeed);
  left -= goalAlloc;
  // Sobrou e a reserva ainda não está completa: completa antes do longo prazo.
  const extraReserve = Math.min(left, Math.max(0, reserveMissing - reserveAlloc));
  reserveAlloc += extraReserve;
  left -= extraReserve;

  steps.push({
    key: "reserva",
    title: "Reserva de emergência",
    done: reserveMissing <= 0 && reserveTarget > 0,
    alloc: round2(reserveAlloc),
    progress: { have: reserveHave, target: reserveTarget },
    lines: [
      `${RESERVE_MONTHS} meses do seu custo de vida (R$ ${costOfLiving.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} por mês)`,
      reserveMissing > 0
        ? `Faltam R$ ${reserveMissing.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${monthsToReserve ? ` · no ritmo sugerido, cerca de ${monthsToReserve} ${monthsToReserve === 1 ? "mês" : "meses"}` : ""}`
        : "Completa! Daqui para frente, só repor se usar.",
      "Conta como reserva o que estiver em aplicações marcadas \"Posso resgatar a qualquer dia\".",
    ],
    why: "A reserva é para imprevistos (saúde, carro, perder o emprego), então precisa de baixo risco e resgate no mesmo dia. É comum usar Tesouro Selic ou CDB/RDB com liquidez diária pagando pelo menos 100% do CDI. Poupança também funciona, mas costuma render menos.",
  });

  steps.push({
    key: "metas",
    title: "Metas com prazo",
    done: goals.length === 0 || goalAlloc >= goalNeed - 0.01,
    alloc: round2(goalAlloc),
    goals: goals.map((x) => ({ id: x.g.id, name: x.g.name, perMonth: round2(x.p.perMonth ?? 0), color: x.g.color })),
    lines: goals.length
      ? goals.map((x) => `${x.g.name}: R$ ${(x.p.perMonth ?? 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} por mês para chegar no prazo`)
      : ["Nenhuma meta com prazo. Crie em Orçamentos e metas para entrar no plano."],
    why: "Para objetivos com data (viagem, carro, casamento), escolha aplicações que vençam ou possam ser resgatadas perto da data, sem risco de cair justo quando você precisar. Para até 2 anos, é comum renda fixa (CDB, Tesouro, LCI/LCA).",
  });

  steps.push({
    key: "longo",
    title: "Longo prazo",
    done: false,
    alloc: round2(Math.max(0, left)),
    lines:
      left > 0
        ? ["O que sobra depois dos passos acima pode ir para objetivos de muitos anos (aposentadoria, independência financeira)."]
        : ["Por enquanto, todo o valor mensal está indo para os passos acima."],
    why: "Com prazo longo dá para aceitar mais oscilação em troca de potencial de rendimento maior. É comum diversificar entre tipos (renda fixa atrelada à inflação, fundos imobiliários, ações), sem concentrar tudo num só. Estude cada tipo antes ou converse com um profissional certificado.",
  });

  return { months: months.length, avgIncome: round2(avgIncome), avgSpend: round2(avgSpend), costOfLiving, surplus, suggested, monthly, steps, invested: port.total };
}
