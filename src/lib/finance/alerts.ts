import { formatBRL } from "@/lib/format";
import { categoryById } from "@/lib/categories";
import { budgetLines, cardSummaries, totalBudget, upcomingWeek } from "./calc";
import { upcomingMaturities } from "./investing";
import type { FinanceData } from "./types";

export type AppAlert = {
  id: string;
  tone: "warning" | "danger" | "info";
  title: string;
  detail: string;
  when: string;
  href?: string;
};

const inDays = (n: number) => (n <= 0 ? "hoje" : n === 1 ? "amanhã" : `em ${n} dias`);

/** Alertas calculados a partir dos dados: faturas vencidas, vencendo, fechando e contas fixas. */
export function buildAlerts(data: FinanceData, now: Date): AppAlert[] {
  const out: AppAlert[] = [];
  for (const s of cardSummaries(data, now)) {
    for (const b of s.overdue) {
      out.push({
        id: `overdue-${s.card.id}-${b.due.getTime()}`,
        tone: "danger",
        title: `Fatura ${s.card.name} vencida`,
        detail: `${formatBRL(b.remaining)} em aberto desde ${b.due.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}`,
        when: "agora",
        href: `/cartoes/${s.card.id}`,
      });
    }
    if (s.daysToClosing <= 3)
      out.push({
        id: `closing-${s.card.id}-${s.nextClosing.getTime()}`,
        tone: "warning",
        title: `Fatura ${s.card.name} fecha ${inDays(s.daysToClosing)}`,
        detail: `Compras depois do dia ${s.card.closingDay} vão para a fatura seguinte`,
        when: inDays(s.daysToClosing),
        href: `/cartoes/${s.card.id}`,
      });
  }
  for (const u of upcomingWeek(data, now)) {
    if (u.paid || u.kind === "income") continue;
    // Contas fixas: avisa 3 dias antes, no dia e quando vencer sem pagar. Faturas: até 5 dias antes.
    const limit = u.kind === "bill" ? 3 : 5;
    if (u.daysLeft > limit) continue;
    const overdue = u.daysLeft < 0;
    out.push({
      // O id muda de "vence em breve" para "venceu": dispensar um não esconde o outro.
      id: `due-${u.key}-${overdue ? "late" : "soon"}`,
      tone: overdue || u.daysLeft <= 1 ? "danger" : "warning",
      title: overdue ? `${u.label} venceu e não foi paga` : `${u.label} vence ${inDays(u.daysLeft)}`,
      detail: `${formatBRL(u.amount)} · ${u.accountName}`,
      when: overdue ? `há ${-u.daysLeft} ${u.daysLeft === -1 ? "dia" : "dias"}` : inDays(u.daysLeft),
      href: u.cardId ? `/cartoes/${u.cardId}` : u.kind === "bill" ? "/contas-fixas" : undefined,
    });
  }
  // Orçamentos do mês atual: avisa a partir de 80% e quando passa do limite.
  const y = now.getFullYear();
  const m = now.getMonth();
  const total = totalBudget(data, now, y, m);
  const lines = [...budgetLines(data, now, y, m).map((l) => ({ ...l, name: categoryById(l.key).label, key: l.key as string })), { ...total, key: "total", name: "Teto do mês" }];
  for (const l of lines) {
    if (!l.limit || (l.level !== "atencao" && l.level !== "estourou")) continue;
    const over = l.level === "estourou";
    out.push({
      id: `budget-${l.key}-${y}-${m}-${l.level}`,
      tone: over ? "danger" : "warning",
      title: over ? `${l.name}: passou do limite` : `${l.name}: ${Math.round(l.pct)}% do limite`,
      detail: over ? `Gastou ${formatBRL(l.spent)} de ${formatBRL(l.limit)} (${formatBRL(-l.remaining)} a mais)` : `Restam ${formatBRL(l.remaining)} de ${formatBRL(l.limit)} neste mês`,
      when: "este mês",
      href: "/orcamentos",
    });
  }
  // Investimentos vencendo nos próximos 30 dias.
  for (const { inv, days } of upcomingMaturities(data, now)) {
    out.push({
      id: `venc-${inv.id}-${days <= 7 ? "7" : "30"}`,
      tone: days <= 7 ? "warning" : "info",
      title: `${inv.name} vence ${inDays(days)}`,
      detail: "Decida se vai resgatar ou reaplicar",
      when: inDays(days),
      href: "/investimentos",
    });
  }
  return out;
}
