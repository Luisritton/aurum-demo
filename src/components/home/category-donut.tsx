"use client";

import * as React from "react";
import { ArrowDownRight, ArrowLeft, ArrowUpRight } from "lucide-react";

import { Money } from "@/components/money";
import { categoryById, type CategoryId } from "@/lib/categories";
import type { CategoryTotal } from "@/lib/finance/calc";
import { cn } from "@/lib/utils";
import { Panel } from "./panel";

const R = 80;
const STROKE = 24;
const C = 2 * Math.PI * R;
const GAP = 2.5; // espaço entre as fatias (na cor do fundo)

function Donut({ cats, active, onHover, onPick }: {
  cats: CategoryTotal[];
  active: CategoryId | null;
  onHover: (id: CategoryId | null) => void;
  onPick: (id: CategoryId) => void;
}) {
  const total = cats.reduce((s, c) => s + c.total, 0);
  // Início de cada fatia = soma das fatias anteriores.
  const starts = cats.map((_, i) => cats.slice(0, i).reduce((s, c) => s + (c.total / total) * C, 0));
  const focus = active ? cats.find((c) => c.id === active) : null;

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[13.5rem]">
      <svg viewBox="0 0 200 200" className="size-full -rotate-90" role="img" aria-label="Gastos por categoria">
        <circle cx={100} cy={100} r={R} fill="none" stroke="var(--muted)" strokeWidth={STROKE} />
        {cats.map((c, i) => {
          const len = (c.total / total) * C;
          return (
            <circle
              key={c.id}
              cx={100}
              cy={100}
              r={R}
              fill="none"
              stroke={categoryById(c.id).color}
              strokeWidth={active === c.id ? STROKE + 6 : STROKE}
              strokeDasharray={`${Math.max(0, len - GAP)} ${C}`}
              strokeDashoffset={-starts[i]}
              className={cn("cursor-pointer transition-all duration-200", active && active !== c.id && "opacity-35")}
              onMouseEnter={() => onHover(c.id)}
              onMouseLeave={() => onHover(null)}
              onClick={() => onPick(c.id)}
            >
              <title>{`${categoryById(c.id).label}: ${c.pct.toFixed(0)}%`}</title>
            </circle>
          );
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-xs text-muted-foreground">{focus ? categoryById(focus.id).label : "Total gasto"}</span>
        <Money value={focus ? focus.total : total} className="cn-font-heading text-xl font-semibold" />
        {focus && <span className="text-xs text-muted-foreground">{focus.pct.toFixed(0)}% do mês</span>}
      </div>
    </div>
  );
}

function Delta({ c }: { c: CategoryTotal }) {
  if (c.prev <= 0) return <span className="text-[11px] text-muted-foreground">novo</span>;
  const d = ((c.total - c.prev) / c.prev) * 100;
  const up = d > 0;
  if (Math.abs(d) < 1) return <span className="text-[11px]">igual ao mês passado</span>;
  return (
    <span className={cn("inline-flex items-center text-[11px] font-medium", up ? "text-expense" : "text-income")} title="Comparado ao mesmo período do mês passado">
      {up ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}
      {Math.abs(Math.round(d))}% vs mês passado
    </span>
  );
}

export function CategoryDonut({ cats }: { cats: CategoryTotal[] }) {
  const [hover, setHover] = React.useState<CategoryId | null>(null);
  const [picked, setPicked] = React.useState<CategoryId | null>(null);
  const sorted = [...cats].sort((a, b) => b.total - a.total);
  const detail = picked ? cats.find((c) => c.id === picked) : null;

  return (
    <Panel title="Gastos por categoria" subtitle="Clique numa categoria para ver os gastos dela">
      {cats.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Nenhum gasto neste mês.</p>
      ) : (
        <div className="grid items-center gap-6 sm:grid-cols-[12rem_minmax(0,1fr)]">
          <Donut cats={cats} active={hover ?? picked} onHover={setHover} onPick={(id) => setPicked((p) => (p === id ? null : id))} />

          {detail ? (
            <div className="min-w-0">
              <button type="button" onClick={() => setPicked(null)} className="mb-2 flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                <ArrowLeft className="size-3.5" /> Todas as categorias
              </button>
              <p className="flex items-center gap-2 text-sm font-semibold">
                <span className="size-2.5 rounded-full" style={{ background: categoryById(detail.id).color }} />
                {categoryById(detail.id).label}
                <span className="font-normal text-muted-foreground">· {detail.entries.length} gastos</span>
              </p>
              <ul className="mt-2 max-h-64 overflow-y-auto pr-1">
                {detail.entries.map((e, i) => (
                  <li key={`${e.tx.id}-${i}`} className="flex items-center justify-between gap-3 border-b border-border/60 py-2 text-sm last:border-0">
                    <span className="min-w-0 truncate">
                      {e.tx.description}
                      {e.total && <span className="text-muted-foreground"> · {e.n}/{e.total}</span>}
                      <span className="block text-[11px] text-muted-foreground">{e.date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}</span>
                    </span>
                    <Money value={e.amount} className="font-medium" />
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <ul className="flex min-w-0 flex-col gap-0.5" aria-label="Legenda">
              {sorted.map((c) => {
                const cat = categoryById(c.id);
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onMouseEnter={() => setHover(c.id)}
                      onMouseLeave={() => setHover(null)}
                      onClick={() => setPicked(c.id)}
                      className={cn("flex w-full items-start gap-2.5 rounded-xl px-2 py-1.5 text-left text-sm transition-colors hover:bg-muted/60", hover === c.id && "bg-muted/60")}
                    >
                      <span className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ background: cat.color }} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="truncate">{cat.label}</span>
                          <Money value={c.total} className="font-medium" />
                        </span>
                        <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                          {c.pct.toFixed(0)}% do total · <Delta c={c} />
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </Panel>
  );
}
