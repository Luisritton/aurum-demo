"use client";

import Link from "next/link";
import { ArrowDownLeft, Check, ChevronRight, CreditCard, ReceiptText, Undo2 } from "lucide-react";

import { Money } from "@/components/money";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { categoryById } from "@/lib/categories";
import { bankColor } from "@/lib/finance/banks";
import type { InstallmentMonth, SpendEntry, Upcoming } from "@/lib/finance/calc";
import type { BankId, FinanceData } from "@/lib/finance/types";
import { cn } from "@/lib/utils";
import { Panel } from "./panel";

const when = (n: number) => (n === 0 ? "Hoje" : n === 1 ? "Amanhã" : `Em ${n} dias`);

/* ---------- Contas a vencer (7 dias) ---------- */

export function UpcomingPanel({ items, onTogglePaid }: { items: Upcoming[]; onTogglePaid: (item: Upcoming) => void }) {
  const toPay = items.filter((i) => i.kind !== "income" && !i.paid).reduce((s, i) => s + i.amount, 0);
  // Pagas descem para o fim da lista.
  const ordered = [...items].sort((a, b) => Number(a.paid) - Number(b.paid));

  return (
    <Panel
      title="Próximos 7 dias"
      subtitle={<>A pagar: <Money value={toPay} className="font-medium text-foreground" /></>}
    >
      {items.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Nada vencendo nos próximos 7 dias.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {ordered.map((i) => {
            const isPaid = i.paid;
            const urgent = i.kind !== "income" && i.daysLeft <= 1 && !isPaid;
            return (
              <li key={i.key} className={cn("rounded-2xl border p-3 transition-opacity", urgent && "border-warning/40 bg-warning/8", isPaid && "opacity-60")}>
                <div className="flex items-center gap-3">
                  <span
                    className={cn("grid size-9 shrink-0 place-items-center rounded-xl", i.kind === "income" ? "bg-income/15 text-income" : "bg-muted text-muted-foreground")}
                    style={i.kind === "card" && i.bank && !isPaid ? { background: bankColor(i.bank as BankId, i.color), color: "#fff" } : undefined}
                  >
                    {isPaid ? <Check className="size-4 text-income" /> : i.kind === "card" ? <CreditCard className="size-4" /> : i.kind === "income" ? <ArrowDownLeft className="size-4" /> : <ReceiptText className="size-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={cn("truncate text-sm font-medium", isPaid && i.kind !== "income" && "line-through")}>{i.label}</p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {i.detail} · {i.accountName}
                    </p>
                  </div>
                  <div className="text-right">
                    <Money value={i.kind === "income" ? i.amount : -i.amount} signed={i.kind === "income"} className={cn("block text-sm font-semibold", isPaid && i.kind !== "income" && "line-through")} />
                    <span className={cn("text-[11px]", isPaid ? "font-medium text-income" : urgent ? "font-medium text-warning" : "text-muted-foreground")}>
                      {isPaid ? (i.kind === "income" ? "✓ Recebida" : "✓ Paga") : i.daysLeft < 0 ? `Era dia ${i.date.getDate()}` : when(i.daysLeft)}
                    </span>
                  </div>
                </div>
                {(
                  <button
                    type="button"
                    onClick={() => onTogglePaid(i)}
                    className={cn(
                      "mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl border py-1.5 text-xs font-medium transition-colors",
                      isPaid ? "text-muted-foreground hover:text-foreground" : "border-primary/30 text-primary hover:bg-accent",
                    )}
                  >
                    {isPaid ? (
                      <>
                        <Undo2 className="size-3.5" /> Desfazer
                      </>
                    ) : (
                      <>
                        <Check className="size-3.5" /> {i.kind === "income" ? "Recebi" : "Marcar como paga"}
                      </>
                    )}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

/* ---------- Últimos lançamentos ---------- */

export function RecentPanel({ entries, data }: { entries: SpendEntry[]; data: FinanceData }) {
  const source = (e: SpendEntry) =>
    e.tx.cardId ? data.cards.find((c) => c.id === e.tx.cardId)!.name : data.accounts.find((a) => a.id === e.tx.accountId)?.name ?? "";
  return (
    <Panel
      title="Últimos lançamentos"
      action={
        <Link href="/lancamentos" className="flex items-center gap-0.5 text-xs font-medium text-primary hover:underline">
          Ver todos <ChevronRight className="size-3.5" />
        </Link>
      }
    >
      <ul className="flex flex-col">
        {entries.slice(0, 6).map((e, k) => {
          const cat = categoryById(e.tx.categoryId);
          const Icon = cat.icon;
          return (
            <li key={k} className="flex items-center gap-3 border-b border-border/60 py-2.5 last:border-0">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl" style={{ background: `color-mix(in oklch, ${cat.color} 18%, transparent)`, color: cat.color }}>
                <Icon className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {e.tx.description}
                  {e.total && <span className="font-normal text-muted-foreground"> · {e.n}/{e.total}</span>}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {cat.label} · {source(e)} · {e.date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}
                </p>
              </div>
              <Money value={-e.amount} className="text-sm font-semibold" />
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/* ---------- Parcelas comprometidas (6 meses) ---------- */

export function InstallmentsPanel({ months }: { months: InstallmentMonth[] }) {
  const max = Math.max(...months.map((m) => m.total), 1);
  const total = months.reduce((s, m) => s + m.total, 0);
  return (
    <Panel
      title="Parcelas comprometidas"
      subtitle={<>Próximos 6 meses: <Money value={total} className="font-medium text-foreground" /></>}
      action={
        <Link href="/parcelamentos" className="inline-flex shrink-0 items-center gap-0.5 text-xs font-medium text-primary hover:underline">
          Ver todos <ChevronRight className="size-3.5" />
        </Link>
      }
    >
      <div className="flex h-44 items-end gap-2 border-b border-border pb-0" role="img" aria-label="Valor de parcelas em cada uma das próximas 6 faturas">
        {months.map((m, i) => {
          const label = m.due.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
          return (
            <Tooltip key={i}>
              <TooltipTrigger
                render={
                  <button type="button" className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5 outline-none" aria-label={`${label}: parcelas`}>
                    {i === 0 && m.total > 0 && <Money value={m.total} compact className="text-[11px] font-medium text-muted-foreground" />}
                    <span
                      className="w-full max-w-10 rounded-t-[4px] bg-primary/85 transition-colors group-hover:bg-primary group-focus-visible:bg-primary"
                      style={{ height: `${Math.max(m.total > 0 ? 4 : 0, (m.total / max) * 100)}%` }}
                    />
                  </button>
                }
              />
              <TooltipContent className="max-w-none p-3 text-xs">
                <div className="flex w-56 flex-col gap-1.5">
                  <p className="font-semibold">Fatura de {m.due.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</p>
                  <p>
                    Em parcelas: <Money value={m.total} className="font-semibold" />
                  </p>
                  <ul className="flex flex-col gap-0.5 border-t border-current/15 pt-1.5 opacity-90">
                    {m.items.length === 0 && <li>Nenhuma parcela</li>}
                    {m.items.map((it, k) => (
                      <li key={k} className="flex justify-between gap-2">
                        <span className="truncate">
                          {it.label} {it.n}/{it.total} · {it.card}
                        </span>
                        <Money value={it.amount} />
                      </li>
                    ))}
                  </ul>
                </div>
              </TooltipContent>
            </Tooltip>
          );
        })}
      </div>
      <div className="mt-1.5 flex gap-2">
        {months.map((m, i) => (
          <span key={i} className="flex-1 text-center text-[11px] text-muted-foreground capitalize">
            {m.due.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")}
          </span>
        ))}
      </div>
      {months.some((m, i) => i > 0 && m.total < months[i - 1].total) && (
        <p className="mt-3 text-xs text-muted-foreground">
          Parcelas terminando liberam espaço no orçamento. Passe o mouse nas barras para ver as compras.
        </p>
      )}
    </Panel>
  );
}
