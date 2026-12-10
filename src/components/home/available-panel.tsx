"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Info, Pencil, Target, TrendingUp } from "lucide-react";

import { Money } from "@/components/money";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { bankGradient, bankTextColor } from "@/lib/finance/banks";
import type { MonthOverview } from "@/lib/finance/calc";
import type { Account, ExpectedIncome } from "@/lib/finance/types";
import { formatBRL, parseBRL, toInputBRL } from "@/lib/format";
import { useAppState } from "@/lib/app-state";
import { cn } from "@/lib/utils";

function Row({ label, value, sign }: { label: string; value: number; sign: "+" | "−" | "" }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">
        {sign && <span className="text-muted-foreground">{sign} </span>}
        <Money value={value} />
      </span>
    </div>
  );
}

/** Meta de economia do mês: mostra se a previsão chega lá e quanto dá para gastar por dia. */
function SavingsGoal({ o, goal, onGoalChange }: { o: MonthOverview; goal?: number; onGoalChange: (v: number | null) => void }) {
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState("");
  const reached = goal !== undefined && o.forecast >= goal;
  const perDay = goal !== undefined && o.daysLeft > 0 ? (o.available - goal) / o.daysLeft : 0;

  const save = () => {
    const raw = draft.trim();
    const v = Number(raw.replace(/\./g, "").replace(",", ".").replace(/[^\d.]/g, ""));
    // Vazio ou zero remove a meta.
    if (!raw || v === 0) onGoalChange(null);
    else if (Number.isFinite(v) && v > 0) onGoalChange(Math.round(v));
    setEditing(false);
  };

  return (
    <div className="mt-3 border-t border-primary/15 pt-3">
      <div className="flex items-center gap-2 text-xs">
        <Target className="size-3.5 text-primary" />
        <span className="text-muted-foreground">Meta de economia:</span>
        {editing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
            className="flex items-center gap-1"
          >
            <span className="text-muted-foreground">R$</span>
            <input
              autoFocus
              inputMode="decimal"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={save}
              onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
              aria-label="Valor da meta de economia"
              className="money w-20 rounded-md border border-input bg-background px-1.5 py-0.5 text-xs outline-none focus:border-primary"
            />
          </form>
        ) : (
          <button
            type="button"
            onClick={() => {
              setDraft(goal !== undefined ? String(goal) : "");
              setEditing(true);
            }}
            className="inline-flex items-center gap-1 font-semibold underline decoration-primary/40 decoration-dashed underline-offset-4 hover:decoration-primary"
            title={goal !== undefined ? "Clique para mudar a meta (deixe vazio para remover)" : "Clique para definir uma meta"}
          >
            {goal !== undefined ? (
              <>
                <Money value={goal} />/mês
              </>
            ) : (
              "definir"
            )}
            <Pencil className="size-3 text-muted-foreground" />
          </button>
        )}
      </div>
      {goal !== undefined && (
      <p className={cn("mt-1.5 text-xs", reached ? "text-income" : "text-foreground")}>
        {reached ? (
          <>
            ✓ Meta atingida: sobram <Money value={o.forecast - goal} className="font-semibold" /> além dela.
          </>
        ) : perDay > 0 ? (
          <>
            Faltam <Money value={goal - o.forecast} className="font-semibold" /> para a meta. Para chegar lá, gaste até{" "}
            <Money value={perDay} className="font-semibold" /> por dia.
          </>
        ) : (
          <>Neste mês não dá para chegar à meta só cortando os gastos do dia a dia.</>
        )}
      </p>
      )}
    </div>
  );
}

/** "de R$ X de renda": clicando, edita o salário fixo ali mesmo (quando há uma entrada fixa só). */
function IncomeValue({ o, incomes, onIncomeChange }: { o: MonthOverview; incomes: ExpectedIncome[]; onIncomeChange: (id: string, amount: number) => void }) {
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState("");

  if (incomes.length === 0) {
    return (
      <Link href="/cartoes" className="font-medium text-primary hover:underline">
        cadastrar salário
      </Link>
    );
  }
  if (incomes.length > 1) {
    // Mais de uma entrada fixa: a soma é editada em Cartões e contas.
    return (
      <Link href="/cartoes" title="Editar em Cartões e contas → Entradas previstas" className="font-medium text-foreground underline decoration-primary/40 decoration-dashed underline-offset-4 hover:decoration-primary">
        <Money value={o.incomeMonth} />
      </Link>
    );
  }
  const income = incomes[0];
  const save = () => {
    const v = parseBRL(draft);
    if (v !== null && v > 0) onIncomeChange(income.id, v);
    setEditing(false);
  };
  return editing ? (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="inline-flex items-center gap-1"
    >
      R$
      <input
        autoFocus
        inputMode="decimal"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
        aria-label="Salário fixo"
        className="money w-24 rounded-md border border-input bg-background px-1.5 py-0.5 text-xs text-foreground outline-none focus:border-primary"
      />
    </form>
  ) : (
    <button
      type="button"
      onClick={() => {
        setDraft(toInputBRL(income.amount));
        setEditing(true);
      }}
      title="Clique para mudar o salário fixo"
      className="inline-flex items-center gap-1 font-medium text-foreground underline decoration-primary/40 decoration-dashed underline-offset-4 hover:decoration-primary"
    >
      <Money value={o.incomeMonth} />
      <Pencil className="size-3 text-muted-foreground" />
    </button>
  );
}

export function AvailablePanel({ o, accounts, monthLabel, goal, onGoalChange, incomes, onIncomeChange }: {
  o: MonthOverview;
  accounts: Account[];
  monthLabel: string;
  goal?: number;
  onGoalChange: (v: number | null) => void;
  incomes: ExpectedIncome[];
  onIncomeChange: (id: string, amount: number) => void;
}) {
  const { privacy } = useAppState();
  const up = (o.vsLastMonth ?? 0) > 0;

  return (
    <section className="relative flex min-w-0 flex-col overflow-hidden rounded-3xl border bg-card p-5 shadow-sm sm:p-6">
      <div className="pointer-events-none absolute -top-32 -right-24 size-80 rounded-full bg-gold-500/15 blur-3xl" />

      <div className="relative flex items-center gap-1.5 text-sm text-muted-foreground">
        {o.isCurrent ? "Disponível no mês" : `Resultado de ${monthLabel.toLowerCase()}`}
        {o.isCurrent && (
          <Tooltip>
            <TooltipTrigger render={<button type="button" aria-label="Como é calculado" className="text-muted-foreground/70 hover:text-foreground"><Info className="size-3.5" /></button>} />
            <TooltipContent className="max-w-64">
              Saldo das contas + entradas que ainda vão cair − contas fixas a pagar − faturas que vencem neste mês. O limite dos cartões não entra, porque não é dinheiro seu.
            </TooltipContent>
          </Tooltip>
        )}
      </div>

      <div className="@container relative mt-1">
        <Money
          value={o.isCurrent ? o.available : o.incomeMonth - o.spentMonth}
          animate
          className="cn-font-heading text-[clamp(1.75rem,13cqw,3rem)] leading-tight font-semibold"
        />
      </div>

      {o.vsLastMonth !== null && (
        <p className="relative mt-1 flex items-center gap-1 text-xs text-muted-foreground">
          <span className={cn("inline-flex items-center gap-0.5 font-medium", up ? "text-expense" : "text-income")}>
            {up ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
            {Math.abs(Math.round(o.vsLastMonth))}%
          </span>
          de gastos {up ? "a mais" : "a menos"} que no mesmo período do mês passado
        </p>
      )}

      {/* Gasto x renda do mês */}
      <div className="relative mt-5">
        <div className="mb-1.5 flex justify-between text-xs text-muted-foreground">
          <span>
            Gasto <Money value={o.spentMonth} className="font-medium text-foreground" />
          </span>
          <span>
            de <IncomeValue o={o} incomes={incomes} onIncomeChange={onIncomeChange} /> de renda
          </span>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-muted" role="meter" aria-valuenow={Math.round(o.spentPctOfIncome)} aria-valuemin={0} aria-valuemax={100} aria-label="Quanto da renda já foi gasto">
          <div
            className={cn("h-full rounded-full transition-[width] duration-700", o.spentPctOfIncome > 85 ? "bg-expense" : "bg-gold-gradient")}
            style={{ width: `${o.spentPctOfIncome}%` }}
          />
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground">{Math.round(o.spentPctOfIncome)}% da renda do mês já foi gasta</p>
        {o.receivedFixed !== null && Math.abs(o.receivedFixed - o.incomeMonth) > 0.005 && (
          <p className="mt-1 text-xs text-muted-foreground">
            Recebido este mês: <Money value={o.receivedFixed} className="font-medium text-foreground" /> (
            <Money value={Math.abs(o.incomeMonth - o.receivedFixed)} /> {o.receivedFixed < o.incomeMonth ? "a menos" : "a mais"} que o salário fixo)
          </p>
        )}
      </div>

      {o.isCurrent && (
        <>
          {/* Previsão do fim do mês */}
          <div className="relative mt-5 rounded-2xl border border-primary/25 bg-accent/60 p-4">
            <div className="flex items-start gap-3">
              <div className="grid size-8 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
                <TrendingUp className="size-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm">
                  No ritmo atual, {o.forecast >= 0 ? "sobram" : "faltam"}{" "}
                  <Money value={Math.abs(o.forecast)} className={cn("font-semibold", o.forecast < 0 && "text-expense")} /> no fim do mês.
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {privacy
                    ? "Média dos gastos do dia a dia × dias que faltam."
                    : `Média de ${formatBRL(o.dailyPace)} por dia nos gastos do dia a dia × ${o.daysLeft} ${o.daysLeft === 1 ? "dia que falta" : "dias que faltam"}.`}
                </p>
              </div>
            </div>
            <SavingsGoal o={o} goal={goal} onGoalChange={onGoalChange} />
          </div>

          {/* Como chegamos no número */}
          <div className="relative mt-5 flex flex-col gap-2 border-t pt-4">
            <Row label="Saldo nas contas" value={o.accountsTotal} sign="" />
            <Row label="Entradas que ainda vão cair" value={o.pendingIncome} sign="+" />
            <Row label="Contas fixas a pagar" value={o.pendingBills} sign="−" />
            <Row label="Faturas que vencem no mês" value={o.cardBillsDue} sign="−" />
            {o.owedPeople > 0 && <Row label="Você deve a pessoas" value={o.owedPeople} sign="−" />}
          </div>

          <div className="relative mt-4 grid grid-cols-3 gap-2">
            {accounts.map((a) => (
              <div
                key={a.id}
                className="relative overflow-hidden rounded-2xl px-2.5 py-3 shadow-[0_8px_20px_-12px_rgba(0,0,0,0.6)] sm:px-3"
                style={{ background: bankGradient(a.bank, a.color), color: bankTextColor(a.bank) }}
              >
                <div className="pointer-events-none absolute -top-6 -right-6 size-16 rounded-full bg-white/10" />
                <p className="relative truncate text-[11px] font-medium opacity-80">{a.name}</p>
                <Money value={a.balance} animate className="relative mt-1 block text-xs font-semibold tracking-tight sm:text-base" />
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
