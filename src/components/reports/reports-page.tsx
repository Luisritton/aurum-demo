"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowDownRight, ArrowUpRight, CreditCard, Download, Landmark, Minus, ReceiptText, Store } from "lucide-react";
import { toast } from "sonner";

import { Panel, PanelSkeleton } from "@/components/home/panel";
import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { useAppState } from "@/lib/app-state";
import { categoryById, type CategoryId } from "@/lib/categories";
import {
  categoryComparison,
  categoryRanking,
  categorySeries,
  firstDataMonth,
  fixedWeight,
  monthRows,
  monthShortLabel,
  periodEntries,
  reportMonths,
  sourceRanking,
  storeRanking,
  transactionsCsv,
  weekdaySpending,
} from "@/lib/finance/reports";
import { monthlyAportes } from "@/lib/finance/investing";
import { useFinance } from "@/lib/finance/use-finance";
import { formatBRL, formatMonth } from "@/lib/format";
import { cn } from "@/lib/utils";
import { BarList, Legend, TrendChart, type Series } from "./charts";

const PERIODS = [3, 6, 12] as const;
const MAX_LINES = 4;

function Tile({ label, children, hint }: { label: string; children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-3xl border bg-card p-4 shadow-sm">
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="cn-font-heading truncate text-xl font-semibold">{children}</div>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function ReportsPage() {
  const f = useFinance();
  const { shiftMonth, privacy } = useAppState();
  const router = useRouter();
  const [period, setPeriod] = React.useState<(typeof PERIODS)[number]>(6);
  const [picked, setPicked] = React.useState<CategoryId[] | null>(null);

  if (!f) return <PanelSkeleton className="h-[40rem]" />;
  const { data, now, y, m } = f;

  const months = reportMonths(data, y, m, period);
  const rows = monthRows(data, now, months);
  const entries = periodEntries(data, months);
  const first = firstDataMonth(data);
  const refIndex = rows.length - 1;

  const income = rows.reduce((s, r) => s + r.income, 0);
  const expense = rows.reduce((s, r) => s + r.expense, 0);
  const refunds = -entries.filter((e) => e.amount < 0).reduce((s, e) => s + e.amount, 0);
  const left = income - expense;
  const savedPct = income > 0 ? (left / income) * 100 : null;
  const avg = expense / rows.length;

  const labels = rows.map((r) => r.label);
  const flow: Series[] = [
    { key: "income", label: "Entradas", color: "var(--income)", values: rows.map((r) => r.income) },
    { key: "expense", label: "Gastos", color: "var(--expense)", values: rows.map((r) => r.expense) },
  ];
  const balance: Series[] = [{ key: "balance", label: "Saldo nas contas", color: "var(--primary)", values: rows.map((r) => r.balance) }];

  const catRank = categoryRanking(entries);
  const lines = categorySeries(data, months);
  const chosen = (picked ?? catRank.slice(0, MAX_LINES).map((c) => c.id)).filter((id) => lines.some((l) => l.id === id));
  const catSeries: Series[] = lines.filter((l) => chosen.includes(l.id)).map((l) => ({ key: l.id, label: l.label, color: l.color, values: l.values }));
  const toggleCat = (id: CategoryId) => {
    const cur = chosen;
    if (cur.includes(id)) return setPicked(cur.filter((c) => c !== id));
    if (cur.length >= MAX_LINES) return toast.info(`Até ${MAX_LINES} categorias por vez`, { description: "Tire uma para colocar outra." });
    setPicked([...cur, id]);
  };

  const comparison = categoryComparison(data, y, m);
  const stores = storeRanking(entries);
  const sources = sourceRanking(data, entries);
  const weekdays = weekdaySpending(entries);
  const weekMax = Math.max(1, ...weekdays.map((w) => w.total));
  const topDays = [...weekdays].sort((a, b) => b.total - a.total).filter((w) => w.total > 0).slice(0, 2);
  const weight = fixedWeight(data, y, m);

  const pickMonth = (i: number) => {
    const r = rows[i];
    const delta = r.y * 12 + r.m - (y * 12 + m);
    if (delta) shiftMonth(delta);
  };
  const openTransactions = (q: string) => router.push(`/lancamentos?${q}`);

  const exportCsv = () => {
    const blob = new Blob([transactionsCsv(data, months)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    const from = months[0];
    const to = months[months.length - 1];
    a.href = URL.createObjectURL(blob);
    a.download = `aurum-lancamentos-${from.y}-${String(from.m + 1).padStart(2, "0")}-a-${to.y}-${String(to.m + 1).padStart(2, "0")}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast.success("Planilha baixada", { description: "Abre no Excel ou no Google Planilhas." });
  };

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      {/* Período e exportar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="grid grid-cols-3 gap-1 rounded-2xl bg-muted p-1">
            {PERIODS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={cn("rounded-xl px-3 py-1.5 text-sm font-medium text-muted-foreground", period === p && "bg-card text-foreground shadow-sm")}
              >
                {p} meses
              </button>
            ))}
          </div>
          {first && rows.length < period && (
            <p className="hidden text-xs text-muted-foreground sm:block">O Aurum começou a registrar em {monthShortLabel(first.y, first.m, true)}.</p>
          )}
        </div>
        <Button variant="outline" size="sm" className="gap-1.5" onClick={exportCsv}>
          <Download className="size-3.5" /> Exportar planilha (CSV)
        </Button>
      </div>
      {first && rows.length < period && (
        <p className="-mt-2 text-xs text-muted-foreground sm:hidden">O Aurum começou a registrar em {monthShortLabel(first.y, first.m, true)}.</p>
      )}

      {/* Resumo do período */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5 [&>*]:min-w-0">
        <Tile label="Entrou">
          <Money value={income} animate />
        </Tile>
        <Tile label="Gastou" hint={refunds > 0 ? <>Reembolsos no período: <Money value={refunds} className="text-income" /></> : undefined}>
          <Money value={expense} animate />
        </Tile>
        <Tile label="Sobrou">
          <Money value={left} animate className={left < 0 ? "text-expense" : undefined} />
        </Tile>
        <Tile label="Você guardou" hint="da renda do período">
          {savedPct === null ? "—" : <span className={savedPct < 0 ? "text-expense" : "text-income"}>{Math.round(savedPct)}%</span>}
        </Tile>
        <Tile label="Gasto médio" hint="por mês">
          <Money value={avg} animate />
        </Tile>
      </div>

      {/* Entradas × gastos */}
      <Panel
        title="Entradas × gastos"
        subtitle={rows.length < 3 ? "Com 3 meses ou mais, vira gráfico de linha. Toque num mês para vê-lo no app." : "Verde: o que sobrou. Vermelho: o que faltou. Toque num mês para vê-lo no app."}
        action={<Legend series={flow} />}
      >
        <TrendChart labels={labels} series={flow} fillBetween={["income", "expense"]} onPick={pickMonth} activeIndex={refIndex} ariaLabel="Entradas e gastos por mês" />
        <ul className="mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          {rows.map((r, i) => (
            <li key={`${r.y}-${r.m}`} className={cn("shrink-0 rounded-xl border px-3 py-1.5 text-xs", i === refIndex && "border-primary/40 bg-primary/5")}>
              <span className="text-muted-foreground">{r.label}: </span>
              <Money value={r.left} signed className="font-medium" />
            </li>
          ))}
        </ul>
      </Panel>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-5 [&>*]:min-w-0">
        {/* Este mês × anterior */}
        <Panel title={`${formatMonth(new Date(y, m, 1))} × mês anterior`} subtitle="Por categoria, do que mais mudou para o que menos mudou">
          {comparison.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Sem gastos nesses dois meses.</p>
          ) : (
            <ul className="flex flex-col">
              {comparison.map((c) => {
                const cat = categoryById(c.id);
                const Icon = cat.icon;
                const up = c.diff > 0.005;
                const down = c.diff < -0.005;
                const Arrow = up ? ArrowUpRight : down ? ArrowDownRight : Minus;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => openTransactions(`categoria=${c.id}`)}
                      className="flex w-full items-center gap-3 border-b border-border/60 py-2.5 text-left last:border-0 hover:opacity-80"
                    >
                      <Icon className="size-4 shrink-0" style={{ color: cat.color }} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{c.label}</span>
                        <span className="block truncate text-xs whitespace-nowrap text-muted-foreground">antes {privacy ? "R$ •••" : formatBRL(c.previous)}</span>
                      </span>
                      <Money value={c.current} className="text-sm font-medium" />
                      <span className={cn("flex w-16 shrink-0 items-center justify-end gap-0.5 text-xs font-medium", up ? "text-expense" : down ? "text-income" : "text-muted-foreground")}>
                        <Arrow className="size-3.5" />
                        {c.pct === null ? "novo" : `${c.pct > 0 ? "+" : ""}${Math.round(c.pct)}%`}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        {/* Saldo */}
        <Panel title="Evolução do saldo" subtitle="Total das suas contas no fim de cada mês (o mês atual mostra o saldo de hoje)">
          <TrendChart labels={labels} series={balance} onPick={pickMonth} activeIndex={refIndex} ariaLabel="Saldo das contas no fim de cada mês" />
        </Panel>
      </div>

      {/* Evolução por categoria */}
      <Panel title="Evolução por categoria" subtitle={`Escolha até ${MAX_LINES} categorias para comparar mês a mês`}>
        <div className="mb-4 flex flex-wrap gap-1.5">
          {lines
            .filter((l) => l.values.some((v) => v > 0))
            .map((l) => {
              const on = chosen.includes(l.id);
              return (
                <button
                  key={l.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleCat(l.id)}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                    on ? "border-foreground/20 bg-muted text-foreground" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <span className="size-2 rounded-full" style={{ background: on ? l.color : "var(--muted-foreground)" }} />
                  {l.label}
                </button>
              );
            })}
        </div>
        {catSeries.length ? (
          <>
            <TrendChart labels={labels} series={catSeries} onPick={pickMonth} activeIndex={refIndex} ariaLabel="Gasto por categoria em cada mês" />
            <div className="mt-2">
              <Legend series={catSeries} />
            </div>
          </>
        ) : (
          <p className="py-10 text-center text-sm text-muted-foreground">Escolha uma categoria acima.</p>
        )}
      </Panel>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-5 [&>*]:min-w-0">
        <Panel title="Ranking de categorias" subtitle="No período · toque para ver os lançamentos">
          {catRank.length ? (
            <BarList
              items={catRank.map((c) => {
                const cat = categoryById(c.id);
                const Icon = cat.icon;
                return { key: c.id, label: c.label, value: c.total, color: cat.color, meta: `${Math.round(c.pct)}%`, icon: <Icon className="size-4 shrink-0" style={{ color: cat.color }} /> };
              })}
              onPick={(k) => openTransactions(`categoria=${k}`)}
            />
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">Sem gastos no período.</p>
          )}
        </Panel>

        <Panel title="Onde você mais gastou" subtitle="As 10 lojas do período · toque para ver os lançamentos">
          {stores.length ? (
            <BarList
              items={stores.map((s) => ({
                key: s.label,
                label: s.label,
                value: s.total,
                meta: `${s.count} ${s.count === 1 ? "compra" : "compras"}`,
                icon: <Store className="size-4 shrink-0 text-muted-foreground" />,
              }))}
              onPick={(k) => openTransactions(`busca=${encodeURIComponent(k)}`)}
            />
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">Sem gastos no período.</p>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-5 xl:grid-cols-3 [&>*]:min-w-0">
        <Panel title="Por cartão e conta" subtitle="De onde saiu o dinheiro no período">
          {sources.length ? (
            <BarList
              items={sources.map((s) => ({
                key: s.key,
                label: s.label,
                value: s.total,
                meta: `${Math.round(s.pct)}%`,
                icon: s.kind === "card" ? <CreditCard className="size-4 shrink-0 text-muted-foreground" /> : <Landmark className="size-4 shrink-0 text-muted-foreground" />,
              }))}
            />
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">Sem gastos no período.</p>
          )}
        </Panel>

        <Panel
          title="Dias da semana"
          subtitle={topDays.length ? `Você gasta mais ${topDays.length === 2 ? `${topDays[0].name} e ${topDays[1].name}` : `${topDays[0].name}`}` : "Compras do dia a dia"}
        >
          <div className="flex h-36 items-end gap-2">
            {weekdays.map((w) => {
              const top = topDays.some((t) => t.label === w.label);
              return (
                <div key={w.label} className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5" title={privacy ? w.label : `${w.label}: ${formatBRL(w.total)} em ${w.count} compras`}>
                  <div
                    className={cn("w-full max-w-9 rounded-t-md rounded-b-sm transition-[height] duration-700", top ? "bg-primary" : "bg-muted-foreground/30")}
                    style={{ height: `${Math.max(3, (w.total / weekMax) * 100)}%` }}
                  />
                  <span className={cn("text-[11px]", top ? "font-semibold text-foreground" : "text-muted-foreground")}>{w.label}</span>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">Sem contas fixas, assinaturas e parcelas.</p>
        </Panel>

        <Panel title="Peso das contas fixas" subtitle="Contas fixas e assinaturas × salário fixo">
          {weight.pct === null ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Cadastre o salário fixo em Cartões e contas para ver este número.</p>
          ) : (
            <div className="flex flex-col gap-3">
              <p className="flex items-center gap-3">
                <ReceiptText className="size-5 text-primary" />
                <span className={cn("cn-font-heading text-3xl font-semibold", weight.pct > 50 ? "text-expense" : weight.pct > 35 ? "text-warning" : "text-income")}>
                  {Math.round(weight.pct)}%
                </span>
                <span className="text-sm text-muted-foreground">da sua renda</span>
              </p>
              <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                <div
                  className={cn("h-full rounded-full", weight.pct > 50 ? "bg-expense" : weight.pct > 35 ? "bg-warning" : "bg-income")}
                  style={{ width: `${Math.min(100, weight.pct)}%` }}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                <Money value={weight.fixed} className="font-medium text-foreground" /> de <Money value={weight.income} className="font-medium text-foreground" /> por mês.{" "}
                {weight.pct > 50 ? "Mais da metade da renda já sai comprometida." : weight.pct > 35 ? "Está no limite do recomendado (até 35%)." : "Dentro do recomendado (até 35%)."}
              </p>
            </div>
          )}
        </Panel>
      </div>

      {/* Investimentos: quanto foi aportado em cada mês */}
      {data.investmentEvents.length > 0 && (
        <Panel title="Quanto você investiu no período" subtitle="Aportes de cada mês (resgates não descontam). Para ver se está guardando com regularidade.">
          {(() => {
            const aportes = monthlyAportes(data, months);
            const total = aportes.reduce((s, v) => s + v, 0);
            const withAporte = aportes.filter((v) => v > 0).length;
            return (
              <div className="flex flex-col gap-3">
                <p className="text-sm text-muted-foreground">
                  <Money value={total} className="font-semibold text-foreground" /> no período · aportou em {withAporte} de {aportes.length} {aportes.length === 1 ? "mês" : "meses"}
                </p>
                <TrendChart
                  labels={rows.map((r) => r.label)}
                  series={[{ key: "aportes", label: "Aportes", color: "var(--primary)", values: aportes }]}
                  ariaLabel="Aportes em investimentos por mês"
                  height={180}
                />
              </div>
            );
          })()}
        </Panel>
      )}
    </div>
  );
}
