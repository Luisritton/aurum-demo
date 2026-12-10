"use client";

import * as React from "react";
import { CheckCircle2, ChevronDown, Circle, Info, Sparkles } from "lucide-react";

import { Panel } from "@/components/home/panel";
import { Money } from "@/components/money";
import { Legend, TrendChart, type Series } from "@/components/reports/charts";
import { useAppState } from "@/lib/app-state";
import { POUPANCA_RATE, projection } from "@/lib/finance/investing";
import { moneyPlan } from "@/lib/finance/planner";
import type { Cdi } from "@/lib/finance/use-cdi";
import { useFinance } from "@/lib/finance/use-finance";
import { formatBRL, parseBRL, toInputBRL } from "@/lib/format";
import { cn } from "@/lib/utils";

const MONTHLY_KEY = "aurum:plano-valor-mensal";
const readMonthly = () => {
  try {
    const v = localStorage.getItem(MONTHLY_KEY);
    return v ? Number(v) : null;
  } catch {
    return null;
  }
};

export function Disclaimer() {
  return (
    <p className="flex items-start gap-2 rounded-xl bg-muted/50 px-3 py-2 text-[11px] text-muted-foreground">
      <Info className="mt-0.5 size-3.5 shrink-0" />
      Conteúdo educativo, não é recomendação de investimento. Os valores são estimativas brutas (sem imposto) feitas a partir dos seus registros. Antes de investir,
      leia sobre o produto ou converse com um profissional certificado.
    </p>
  );
}

/** "Plano do seu dinheiro": prioridades em ordem e quanto vai para cada uma. */
export function MoneyPlan({ cdi }: { cdi: Cdi }) {
  const f = useFinance()!;
  const { privacy } = useAppState();
  const [override, setOverride] = React.useState<number | null>(() => readMonthly());
  const [input, setInput] = React.useState<string | null>(null);
  const [open, setOpen] = React.useState<string | null>(null);
  const plan = moneyPlan(f.data, f.now, cdi.rate, override);
  const brl = (n: number) => (privacy ? "R$ •••" : formatBRL(n));

  const commit = () => {
    if (input === null) return;
    const v = parseBRL(input);
    const next = v && v > 0 ? v : null;
    setOverride(next);
    try {
      if (next) localStorage.setItem(MONTHLY_KEY, String(next));
      else localStorage.removeItem(MONTHLY_KEY);
    } catch {
      /* sem armazenamento */
    }
    setInput(null);
  };

  return (
    <Panel title={<span className="flex items-center gap-2"><Sparkles className="size-4 text-primary" /> Plano do seu dinheiro</span>} subtitle="Feito com os seus números: renda, gastos, dívidas, metas e investimentos">
      <div className="flex flex-col gap-4">
        <div className="grid gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-3 sm:grid-cols-[1fr_auto] sm:items-center">
          <div className="text-sm">
            {plan.months ? (
              <>
                Nos últimos {plan.months} {plan.months === 1 ? "mês" : "meses"}, entrou em média <span className="font-semibold">{brl(plan.avgIncome)}</span> e saiu{" "}
                <span className="font-semibold">{brl(plan.avgSpend)}</span>. Sobra média: <span className={cn("font-semibold", plan.surplus < 0 && "text-expense")}>{brl(plan.surplus)}</span>.
              </>
            ) : (
              <>Ainda não há meses completos registrados: o plano usa as suas entradas e contas fixas. Fica mais preciso com o tempo.</>
            )}
            <span className="mt-1 block text-xs text-muted-foreground">
              Sugestão: guardar 80% da sobra ({brl(plan.suggested)}) e deixar 20% de folga. Você pode mudar o valor.
            </span>
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Vou guardar por mês</span>
            <span className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">R$</span>
              <input
                inputMode="decimal"
                value={input ?? toInputBRL(plan.monthly)}
                onChange={(e) => setInput(e.target.value)}
                onBlur={commit}
                onKeyDown={(e) => e.key === "Enter" && commit()}
                aria-label="Quanto vou guardar por mês"
                className="h-10 w-full rounded-lg border border-input bg-card pr-3 pl-9 text-sm font-semibold sm:w-36"
              />
            </span>
            {override !== null && (
              <button
                type="button"
                className="text-left text-[11px] text-primary hover:underline"
                onClick={() => {
                  setOverride(null);
                  try {
                    localStorage.removeItem(MONTHLY_KEY);
                  } catch {
                    /* sem armazenamento */
                  }
                }}
              >
                Voltar para a sugestão
              </button>
            )}
          </label>
        </div>

        <ol className="flex flex-col gap-2">
          {plan.steps.map((s, i) => {
            const expanded = open === s.key;
            return (
              <li key={s.key} className={cn("rounded-2xl border", s.done && "border-income/30")}>
                <button type="button" onClick={() => setOpen(expanded ? null : s.key)} className="flex w-full items-center gap-3 p-3 text-left">
                  {s.done ? <CheckCircle2 className="size-5 shrink-0 text-income" /> : <Circle className="size-5 shrink-0 text-muted-foreground" />}
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">
                      {i + 1}. {s.title}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">{s.lines[0]}</span>
                  </span>
                  {s.alloc > 0 && (
                    <span className="shrink-0 text-right">
                      <span className="block text-sm font-semibold tabular-nums">{brl(s.alloc)}</span>
                      <span className="block text-[10px] text-muted-foreground">por mês</span>
                    </span>
                  )}
                  <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", expanded && "rotate-180")} />
                </button>
                {s.progress && s.progress.target > 0 && (
                  <div className="px-3 pb-3">
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-primary transition-[width] duration-700" style={{ width: `${Math.min(100, (s.progress.have / s.progress.target) * 100)}%` }} />
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {brl(s.progress.have)} de {brl(s.progress.target)}
                    </p>
                  </div>
                )}
                {expanded && (
                  <div className="flex flex-col gap-2 border-t px-3 py-3 text-sm">
                    <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
                      {s.lines.map((l, k) => (
                        <li key={k}>• {l}</li>
                      ))}
                    </ul>
                    <p className="rounded-xl bg-muted/50 px-3 py-2 text-xs">
                      <span className="font-medium">Por quê: </span>
                      {s.why}
                    </p>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        <Disclaimer />
      </div>
    </Panel>
  );
}

/** Simulador "Quanto vou ter": aporte mensal × prazo × rendimento. */
export function Simulator({ cdi, initial, suggested }: { cdi: Cdi; initial: number; suggested: number }) {
  const { privacy } = useAppState();
  const [monthly, setMonthly] = React.useState(suggested > 0 ? toInputBRL(suggested) : "500,00");
  const [years, setYears] = React.useState(10);
  const [rate, setRate] = React.useState(String(cdi.rate).replace(".", ","));
  const [start, setStart] = React.useState(true);
  const m = parseBRL(monthly) ?? 0;
  const r = parseBRL(rate) ?? cdi.rate;
  const base = start ? initial : 0;
  const mine = projection(base, m, years, r);
  const poup = projection(base, m, years, POUPANCA_RATE);
  const last = mine[mine.length - 1];
  const lastPoup = poup[poup.length - 1];
  const series: Series[] = [
    { key: "taxa", label: `Rendendo ${r.toLocaleString("pt-BR")}% ao ano`, color: "var(--primary)", values: mine.map((p) => p.value) },
    { key: "poup", label: "Na poupança", color: "var(--chart-2)", values: poup.map((p) => p.value) },
    { key: "put", label: "Só o que você colocou", color: "var(--muted-foreground)", values: mine.map((p) => p.put), dashed: true },
  ];
  const brl = (n: number) => (privacy ? "R$ •••" : formatBRL(n));

  return (
    <Panel title="Quanto vou ter" subtitle="Simule guardando todo mês, com juros compostos">
      <div className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">Guardando por mês</span>
            <span className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">R$</span>
              <input inputMode="decimal" value={monthly} onChange={(e) => setMonthly(e.target.value)} className="h-10 w-full rounded-lg border border-input bg-transparent pr-3 pl-9 text-sm" aria-label="Valor por mês" />
            </span>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">Por {years} {years === 1 ? "ano" : "anos"}</span>
            <input type="range" min={1} max={30} value={years} onChange={(e) => setYears(Number(e.target.value))} className="h-10 accent-[var(--primary)]" aria-label="Prazo em anos" />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">Rendendo ao ano</span>
            <span className="relative">
              <input inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} className="h-10 w-full rounded-lg border border-input bg-transparent pr-8 pl-3 text-sm" aria-label="Rendimento ao ano" />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">%</span>
            </span>
            <span className="text-[11px] text-muted-foreground">
              {cdi.approx ? "CDI aproximado" : `CDI de hoje: ${cdi.rate.toLocaleString("pt-BR")}% (Banco Central)`}. Taxa constante, para ter uma ideia.
            </span>
          </label>
        </div>
        {initial > 0 && (
          <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground select-none">
            <input type="checkbox" checked={start} onChange={(e) => setStart(e.target.checked)} className="size-4 accent-[var(--primary)]" />
            Começar com o que já tenho investido ({brl(initial)})
          </label>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-primary/30 bg-primary/5 p-3">
            <p className="text-xs text-muted-foreground">Em {years} {years === 1 ? "ano" : "anos"}</p>
            <p className="cn-font-heading text-xl font-semibold">{brl(last.value)}</p>
            <p className="text-[11px] text-muted-foreground">
              {brl(last.put)} seus + <span className="text-income">{brl(last.value - last.put)} de juros</span>
            </p>
          </div>
          <div className="rounded-2xl border p-3">
            <p className="text-xs text-muted-foreground">Na poupança</p>
            <p className="cn-font-heading text-xl font-semibold">{brl(lastPoup.value)}</p>
            <p className="text-[11px] text-muted-foreground">diferença de {brl(last.value - lastPoup.value)}</p>
          </div>
        </div>
        <Legend series={series} />
        <TrendChart labels={mine.map((p) => (p.year === 0 ? "hoje" : `${p.year}a`))} series={series} ariaLabel="Projeção do dinheiro guardado ano a ano" height={220} />
        <Disclaimer />
      </div>
    </Panel>
  );
}

export { Money };
