"use client";

import * as React from "react";
import { CalendarClock, History, Landmark, MoreHorizontal, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/cards/dialogs";
import { Panel, PanelSkeleton } from "@/components/home/panel";
import { Money } from "@/components/money";
import { BarList, Legend, TrendChart, type Series } from "@/components/reports/charts";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAppState } from "@/lib/app-state";
import { INVESTMENT_TYPES, byType, investmentRows, portfolioHistory, portfolioSummary, type InvestmentRow } from "@/lib/finance/investing";
import { moneyPlan } from "@/lib/finance/planner";
import { monthShortLabel } from "@/lib/finance/reports";
import { useCdi } from "@/lib/finance/use-cdi";
import { useFinance } from "@/lib/finance/use-finance";
import { formatBRL } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EventDialog, HistoryDialog, InvestmentFormDialog, type EventTarget, type InvestmentFormTarget } from "./investment-dialogs";
import { MoneyPlan, Simulator } from "./money-plan";

const dmy = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" });
const pct = (n: number | null) => (n === null ? "" : `${n >= 0 ? "+" : ""}${n.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`);

function Tile({ label, children, hint }: { label: string; children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-3xl border bg-card p-4 shadow-sm">
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="cn-font-heading truncate text-xl font-semibold">{children}</div>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function InvestmentsPage() {
  const f = useFinance();
  const cdi = useCdi();
  const { privacy } = useAppState();
  const [tab, setTab] = React.useState<"abertos" | "encerrados">("abertos");
  const [form, setForm] = React.useState<InvestmentFormTarget>(null);
  const [event, setEvent] = React.useState<EventTarget>(null);
  const [history, setHistory] = React.useState<InvestmentRow | null>(null);
  const [removing, setRemoving] = React.useState<InvestmentRow | null>(null);

  if (!f) return <PanelSkeleton className="h-[40rem]" />;
  const { data, now, actions } = f;
  const rows = investmentRows(data, now, cdi.rate);
  const sum = portfolioSummary(rows);
  const hist = portfolioHistory(data, now, cdi.rate);
  const types = byType(rows);
  const open = rows.filter((r) => !r.inv.closed);
  const closed = rows.filter((r) => r.inv.closed);
  const shown = tab === "abertos" ? open : closed;
  const plan = moneyPlan(data, now, cdi.rate);
  const years = new Set(hist.map((h) => h.y));
  const series: Series[] = [
    { key: "value", label: "Patrimônio", color: "var(--primary)", values: hist.map((h) => h.value) },
    { key: "net", label: "Dinheiro que você colocou", color: "var(--muted-foreground)", values: hist.map((h) => h.net), dashed: true },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          {cdi.approx ? "CDI aproximado: " : `CDI hoje (Banco Central${cdi.date ? `, ${cdi.date.slice(0, 5)}` : ""}): `}
          <span className="font-medium text-foreground">{cdi.rate.toLocaleString("pt-BR")}% ao ano</span>
        </p>
        <Button size="sm" className="gap-1.5 bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)]" onClick={() => setForm({})}>
          <Plus className="size-4" /> Novo investimento
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Tile label="Total investido" hint={`${open.length} ${open.length === 1 ? "aplicação" : "aplicações"}`}>
          <Money value={sum.total} />
        </Tile>
        <Tile label="Quanto rendeu" hint={sum.gainPct !== null ? <span className={cn(sum.gain >= 0 ? "text-income" : "text-expense")}>{pct(sum.gainPct)} sobre o que você colocou</span> : "—"}>
          <Money value={sum.gain} signed />
        </Tile>
        <Tile label="Rendeu este mês" hint={sum.monthGainPct !== null ? pct(sum.monthGainPct) : "estimado"}>
          <Money value={sum.monthGain} signed />
        </Tile>
        <Tile label="Aportes no mês" hint="dinheiro que você colocou">
          <Money value={sum.monthAportes} />
        </Tile>
      </div>

      {rows.length === 0 ? (
        <Panel>
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-primary/12 text-primary">
              <Landmark className="size-6" />
            </span>
            <p className="font-medium">Nenhum investimento ainda</p>
            <p className="max-w-sm text-sm text-muted-foreground">Cadastre o que você já tem aplicado (CDB, poupança, Tesouro, ações…) para ver quanto rende e como evolui.</p>
            <Button size="sm" className="gap-1.5" onClick={() => setForm({})}>
              <Plus className="size-4" /> Cadastrar o primeiro
            </Button>
          </div>
        </Panel>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <Panel className="xl:col-span-2" title="Evolução do patrimônio" subtitle="Fim de cada mês. A distância entre as linhas é o que rendeu.">
            <div className="flex flex-col gap-3">
              <Legend series={series} />
              <TrendChart labels={hist.map((h) => monthShortLabel(h.y, h.m, years.size > 1))} series={series} ariaLabel="Patrimônio investido mês a mês" />
            </div>
          </Panel>
          <Panel title="Por tipo" subtitle="Onde está o seu dinheiro">
            <BarList items={types.map((t) => ({ key: t.id, label: t.label, value: t.value, meta: `${Math.round(t.pct)}%` }))} />
          </Panel>
        </div>
      )}

      {rows.length > 0 && (
        <>
          <div className="grid w-full grid-cols-2 gap-1 rounded-2xl bg-muted p-1 sm:w-80">
            {(
              [
                ["abertos", "Em andamento"],
                ["encerrados", `Encerradas${closed.length ? ` (${closed.length})` : ""}`],
              ] as const
            ).map(([v, l]) => (
              <button key={v} type="button" onClick={() => setTab(v)} className={cn("rounded-xl py-2 text-sm font-medium text-muted-foreground", tab === v && "bg-card text-foreground shadow-sm")}>
                {l}
              </button>
            ))}
          </div>
          {shown.length === 0 ? (
            <p className="text-sm text-muted-foreground">{tab === "abertos" ? "Nenhuma aplicação em andamento." : "Nenhuma aplicação encerrada."}</p>
          ) : (
            INVESTMENT_TYPES.filter((t) => shown.some((r) => r.inv.type === t.id)).map((t) => {
              const list = shown.filter((r) => r.inv.type === t.id);
              return (
                <Panel key={t.id} title={t.label} subtitle={<>Total: <Money value={list.reduce((s, r) => s + r.value, 0)} className="font-medium text-foreground" /></>}>
                  <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                    {list.map((r) => {
                      const days = r.inv.maturity ? Math.round((r.inv.maturity.getTime() - now.getTime()) / 86_400_000) : null;
                      return (
                        <li key={r.inv.id} className="flex flex-col gap-2.5 rounded-2xl border p-3">
                          <div className="flex items-start gap-3">
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium">{r.inv.name}</p>
                              <p className="truncate text-xs text-muted-foreground">
                                {r.inv.institution ?? "—"}
                                {r.rate !== null ? ` · ${r.inv.type === "poupanca" ? "0,5% ao mês" : `${r.inv.cdiPct?.toLocaleString("pt-BR")}% do CDI`} (estimado)` : r.lastUpdate ? ` · valor de ${dmy(r.lastUpdate)}` : " · valor manual"}
                              </p>
                            </div>
                            <div className="shrink-0 text-right">
                              <Money value={r.value} className="block text-sm font-semibold" />
                              <span className={cn("text-[11px]", r.gain >= 0 ? "text-income" : "text-expense")}>
                                {privacy ? "•••" : `${r.gain >= 0 ? "+" : "−"}${formatBRL(Math.abs(r.gain))}`} {pct(r.gainPct)}
                              </span>
                            </div>
                            <DropdownMenu>
                              <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Mais opções" className="shrink-0" />}>
                                <MoreHorizontal className="size-4" />
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-48">
                                <DropdownMenuItem onClick={() => setForm({ inv: r.inv })}>
                                  <Pencil className="size-4" /> Editar
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => setHistory(r)}>
                                  <History className="size-4" /> Histórico
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem variant="destructive" onClick={() => setRemoving(r)}>
                                  <Trash2 className="size-4" /> Apagar
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {r.inv.liquidity && <span className="rounded-full bg-income/12 px-2 py-0.5 text-[10px] font-medium text-income">Liquidez diária · reserva</span>}
                            {r.inv.goalId && <span className="rounded-full bg-primary/12 px-2 py-0.5 text-[10px] font-medium text-primary">Meta: {data.goals.find((g) => g.id === r.inv.goalId)?.name ?? "removida"}</span>}
                            {r.inv.maturity && (
                              <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium", days !== null && days <= 30 && days >= 0 ? "bg-warning/15 text-warning" : "bg-muted text-muted-foreground")}>
                                <CalendarClock className="size-3" /> vence {dmy(r.inv.maturity)}
                                {days !== null && days >= 0 && days <= 60 && ` (em ${days} ${days === 1 ? "dia" : "dias"})`}
                              </span>
                            )}
                          </div>
                          {!r.inv.closed && (
                            <div className="flex flex-wrap gap-2">
                              <Button size="sm" variant="outline" className="h-7" onClick={() => setEvent({ row: r, kind: "aporte" })}>
                                Aportar
                              </Button>
                              <Button size="sm" variant="outline" className="h-7" onClick={() => setEvent({ row: r, kind: "resgate" })} disabled={r.value <= 0}>
                                Resgatar
                              </Button>
                              <Button size="sm" variant="ghost" className="h-7 gap-1 text-muted-foreground" onClick={() => setEvent({ row: r, kind: "valor" })}>
                                <RefreshCw className="size-3.5" /> Atualizar valor
                              </Button>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </Panel>
              );
            })
          )}
        </>
      )}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <MoneyPlan cdi={cdi} />
        <Simulator cdi={cdi} initial={sum.total} suggested={plan.monthly} />
      </div>

      <InvestmentFormDialog target={form} onClose={() => setForm(null)} />
      <EventDialog target={event} onClose={() => setEvent(null)} />
      <HistoryDialog row={history} onClose={() => setHistory(null)} />
      <ConfirmDialog
        open={!!removing}
        title="Apagar investimento?"
        description={removing ? `"${removing.inv.name}" e o histórico dele saem do app. Os saldos das contas não mudam (para devolver dinheiro, use Resgatar).` : ""}
        confirmLabel="Apagar"
        onConfirm={() => {
          if (!removing) return;
          actions.deleteInvestment(removing.inv.id);
          toast.success("Investimento apagado");
        }}
        onClose={() => setRemoving(null)}
      />
    </div>
  );
}
