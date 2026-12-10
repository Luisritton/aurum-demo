"use client";

import Link from "next/link";
import { ChevronRight, TrendingUp } from "lucide-react";

import { Money } from "@/components/money";
import { investmentRows, portfolioSummary } from "@/lib/finance/investing";
import type { FinanceData } from "@/lib/finance/types";
import { useCdi } from "@/lib/finance/use-cdi";
import { cn } from "@/lib/utils";

/** Tela inicial: total investido e quanto rendeu no mês. Some quando não há investimentos. */
export function InvestmentsStrip({ data, now }: { data: FinanceData; now: Date }) {
  const cdi = useCdi();
  if (!data.investments.some((i) => !i.closed)) return null;
  const s = portfolioSummary(investmentRows(data, now, cdi.rate));
  return (
    <Link
      href="/investimentos"
      className="group flex items-center gap-3 rounded-3xl border bg-card px-5 py-4 shadow-sm transition-colors hover:bg-muted/40 lg:col-span-12"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/12 text-primary">
        <TrendingUp className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-muted-foreground">Investimentos</span>
        <span className="flex flex-wrap items-baseline gap-x-2">
          <Money value={s.total} className="cn-font-heading text-lg font-semibold" />
          {s.monthGainPct !== null && (
            <span className={cn("text-xs font-medium", s.monthGain >= 0 ? "text-income" : "text-expense")}>
              {s.monthGain >= 0 ? "+" : ""}
              {s.monthGainPct.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}% no mês
            </span>
          )}
        </span>
      </span>
      <span className="hidden text-right text-xs text-muted-foreground sm:block">
        Rendeu no total
        <Money value={s.gain} signed className="block text-sm font-medium" />
      </span>
      <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}
