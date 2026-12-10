// Cálculos de Investimentos. Valores sempre BRUTOS (sem imposto de renda nem taxas), como no extrato do banco.
import type { FinanceData, Investment, InvestmentEvent, InvestmentType } from "./types";

const round2 = (n: number) => Math.round(n * 100) / 100;
const DAY = 86_400_000;

/** CDI usado quando o Banco Central não responde (aproximado; a tela avisa). */
export const FALLBACK_CDI = 13.65;
/** Poupança com Selic acima de 8,5%: 0,5% ao mês (+ TR, ignorada) ≈ 6,17% ao ano. */
export const POUPANCA_RATE = 6.17;

export const INVESTMENT_TYPES: { id: InvestmentType; label: string; hint: string }[] = [
  { id: "renda_fixa", label: "Renda fixa", hint: "CDB, LCI/LCA, Tesouro, RDB" },
  { id: "poupanca", label: "Poupança", hint: "Rende 0,5% ao mês + TR" },
  { id: "acoes", label: "Ações", hint: "Bolsa de valores" },
  { id: "fiis", label: "Fundos imobiliários", hint: "FIIs" },
  { id: "fundos", label: "Fundos", hint: "Fundos de investimento" },
  { id: "cripto", label: "Cripto", hint: "Bitcoin, outras" },
  { id: "previdencia", label: "Previdência", hint: "PGBL, VGBL" },
  { id: "outros", label: "Outros", hint: "" },
];
export const typeLabel = (t: InvestmentType) => INVESTMENT_TYPES.find((x) => x.id === t)?.label ?? "Outros";

/** Rendimento estimado ao ano (%), ou null quando o valor é atualizado à mão. */
export function annualRate(inv: Investment, cdi: number): number | null {
  if (inv.type === "poupanca") return POUPANCA_RATE;
  if (inv.cdiPct && inv.cdiPct > 0) return (cdi * inv.cdiPct) / 100;
  return null;
}

const grow = (v: number, ratePct: number, from: Date, to: Date) => {
  const days = Math.max(0, (to.getTime() - from.getTime()) / DAY);
  return v * (1 + ratePct / 100) ** (days / 365);
};

const eventsOf = (data: FinanceData, id: string) => data.investmentEvents.filter((e) => e.investmentId === id).sort((a, b) => a.date.getTime() - b.date.getTime());

/** Quanto a aplicação vale numa data: último valor informado + aportes − resgates, com o rendimento estimado no meio. */
export function valueAt(inv: Investment, events: InvestmentEvent[], at: Date, cdi: number) {
  const rate = annualRate(inv, cdi);
  let value = 0;
  let last: Date | null = null;
  for (const e of events) {
    if (e.date > at) break;
    if (last && rate) value = grow(value, rate, last, e.date);
    if (e.kind === "aporte") value += e.amount;
    else if (e.kind === "resgate") value -= e.amount;
    else value = e.amount;
    last = e.date;
  }
  if (last && rate) value = grow(value, rate, last, at);
  return round2(Math.max(0, value));
}

/** Dinheiro que você colocou (aportes − resgates) até uma data. */
export function netInvested(events: InvestmentEvent[], at?: Date) {
  return round2(events.filter((e) => !at || e.date <= at).reduce((s, e) => s + (e.kind === "aporte" ? e.amount : e.kind === "resgate" ? -e.amount : 0), 0));
}

export type InvestmentRow = {
  inv: Investment;
  value: number;
  net: number;
  gain: number;
  gainPct: number | null;
  monthGain: number;
  monthAportes: number;
  rate: number | null;
  /** Último "quanto vale hoje" informado (para os de valor manual). */
  lastUpdate: Date | null;
  events: InvestmentEvent[];
};

export function investmentRows(data: FinanceData, now: Date, cdi: number): InvestmentRow[] {
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  return data.investments.map((inv) => {
    const events = eventsOf(data, inv.id);
    const value = valueAt(inv, events, now, cdi);
    const net = netInvested(events);
    const before = valueAt(inv, events, new Date(monthStart.getTime() - 1), cdi);
    const inMonth = events.filter((e) => e.date >= monthStart);
    const flows = inMonth.reduce((s, e) => s + (e.kind === "aporte" ? e.amount : e.kind === "resgate" ? -e.amount : 0), 0);
    const monthAportes = round2(inMonth.filter((e) => e.kind === "aporte").reduce((s, e) => s + e.amount, 0));
    const lastValor = [...events].reverse().find((e) => e.kind === "valor");
    return {
      inv,
      value,
      net,
      gain: round2(value - net),
      gainPct: net > 0 ? ((value - net) / net) * 100 : null,
      monthGain: round2(value - before - flows),
      monthAportes,
      rate: annualRate(inv, cdi),
      lastUpdate: lastValor?.date ?? null,
      events,
    };
  });
}

export function portfolioSummary(rows: InvestmentRow[]) {
  const open = rows.filter((r) => !r.inv.closed);
  const total = round2(open.reduce((s, r) => s + r.value, 0));
  const net = round2(open.reduce((s, r) => s + r.net, 0));
  const monthGain = round2(open.reduce((s, r) => s + r.monthGain, 0));
  return {
    total,
    net,
    gain: round2(total - net),
    gainPct: net > 0 ? ((total - net) / net) * 100 : null,
    monthGain,
    monthGainPct: total - monthGain > 0 ? (monthGain / (total - monthGain)) * 100 : null,
    monthAportes: round2(rows.reduce((s, r) => s + r.monthAportes, 0)),
    liquid: round2(open.filter((r) => r.inv.liquidity).reduce((s, r) => s + r.value, 0)),
  };
}

/** Patrimônio investido no fim de cada mês, do primeiro aporte até hoje (no máximo 24 meses). */
export function portfolioHistory(data: FinanceData, now: Date, cdi: number) {
  const first = data.investmentEvents.reduce<Date | null>((a, e) => (!a || e.date < a ? e.date : a), null);
  if (!first) return [];
  const out: { y: number; m: number; value: number; net: number }[] = [];
  let d = new Date(first.getFullYear(), first.getMonth(), 1);
  const limit = new Date(now.getFullYear(), now.getMonth() - 23, 1);
  if (d < limit) d = limit;
  for (; d <= now; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
    const end = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    const at = end > now ? now : new Date(end.getTime() - 1);
    let value = 0;
    let net = 0;
    for (const inv of data.investments) {
      const ev = eventsOf(data, inv.id);
      value += valueAt(inv, ev, at, cdi);
      net += netInvested(ev, at);
    }
    out.push({ y: d.getFullYear(), m: d.getMonth(), value: round2(value), net: round2(net) });
  }
  return out;
}

export function byType(rows: InvestmentRow[]) {
  const open = rows.filter((r) => !r.inv.closed && r.value > 0);
  const total = open.reduce((s, r) => s + r.value, 0) || 1;
  return INVESTMENT_TYPES.map((t) => {
    const v = open.filter((r) => r.inv.type === t.id).reduce((s, r) => s + r.value, 0);
    return { ...t, value: round2(v), pct: (v / total) * 100 };
  })
    .filter((t) => t.value > 0)
    .sort((a, b) => b.value - a.value);
}

/** Aportes de cada mês (para os Relatórios). */
export function monthlyAportes(data: FinanceData, months: { y: number; m: number }[]) {
  return months.map(({ y, m }) =>
    round2(data.investmentEvents.filter((e) => e.kind === "aporte" && e.date.getFullYear() === y && e.date.getMonth() === m).reduce((s, e) => s + e.amount, 0)),
  );
}

/** Vencimentos que pedem aviso: 30 e 7 dias antes. */
export function maturityNotices(data: FinanceData, now: Date) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const out: { key: string; inv: Investment; days: number }[] = [];
  for (const inv of data.investments) {
    if (inv.closed || !inv.maturity) continue;
    const days = Math.round((new Date(inv.maturity.getFullYear(), inv.maturity.getMonth(), inv.maturity.getDate()).getTime() - today.getTime()) / DAY);
    if (days === 30 || days === 7) out.push({ key: `venc${days}:${inv.id}`, inv, days });
  }
  return out;
}

/** Vencimentos nos próximos 30 dias (para o sino). */
export function upcomingMaturities(data: FinanceData, now: Date) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return data.investments
    .filter((i) => !i.closed && i.maturity)
    .map((inv) => ({ inv, days: Math.round((inv.maturity!.getTime() - today.getTime()) / DAY) }))
    .filter((x) => x.days >= 0 && x.days <= 30);
}

/* ---------- Simulador "Quanto vou ter" ---------- */

/** Saldo ano a ano com aporte mensal e juros compostos (taxa anual em %). */
export function projection(initial: number, monthly: number, years: number, ratePct: number) {
  const r = (1 + ratePct / 100) ** (1 / 12) - 1;
  let v = initial;
  let put = initial;
  const points = [{ year: 0, value: round2(v), put: round2(put) }];
  for (let mth = 1; mth <= years * 12; mth++) {
    v = v * (1 + r) + monthly;
    put += monthly;
    if (mth % 12 === 0) points.push({ year: mth / 12, value: round2(v), put: round2(put) });
  }
  return points;
}
