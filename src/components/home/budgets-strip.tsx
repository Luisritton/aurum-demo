"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { Money } from "@/components/money";
import { categoryById } from "@/lib/categories";
import type { BudgetLine, BudgetLevel } from "@/lib/finance/calc";
import { formatBRL } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Panel } from "./panel";

const BAR: Record<BudgetLevel, string> = { sem: "bg-muted-foreground/30", ok: "bg-income", atencao: "bg-warning", estourou: "bg-expense" };
const TEXT: Record<BudgetLevel, string> = { sem: "text-muted-foreground", ok: "text-muted-foreground", atencao: "text-warning", estourou: "text-expense" };

/** Tela inicial: as 3 categorias mais perto do limite. Some quando não há limites. */
export function BudgetsStrip({ lines }: { lines: BudgetLine[] }) {
  const top = lines
    .filter((l) => l.limit !== undefined)
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 3);
  if (!top.length) return null;

  return (
    <Panel
      className="lg:col-span-12"
      title="Orçamentos do mês"
      subtitle="As categorias mais perto do limite"
      action={
        <Link href="/orcamentos" className="inline-flex shrink-0 items-center gap-0.5 text-xs font-medium text-primary hover:underline">
          Ver todos <ChevronRight className="size-3.5" />
        </Link>
      }
    >
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {top.map((l) => {
          const cat = categoryById(l.key);
          const Icon = cat.icon;
          return (
            <li key={l.key} className="flex min-w-0 flex-col gap-2">
              <div className="flex items-center gap-2 text-sm">
                <Icon className="size-4 shrink-0" style={{ color: cat.color }} />
                <span className="min-w-0 flex-1 truncate font-medium">{cat.label}</span>
                <span className={cn("text-xs font-semibold", l.level === "ok" ? "text-income" : TEXT[l.level])}>{Math.round(l.pct)}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div className={cn("h-full rounded-full transition-[width] duration-700", BAR[l.level])} style={{ width: `${Math.min(100, l.pct)}%` }} />
              </div>
              <p className={cn("text-xs", TEXT[l.level])}>
                <Money value={l.spent} className="font-medium text-foreground" /> de {formatBRL(l.limit!)}
                {l.remaining < 0 && <> · passou {formatBRL(-l.remaining)}</>}
              </p>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
