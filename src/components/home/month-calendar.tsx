"use client";

import * as React from "react";

import { Money } from "@/components/money";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { bankColor } from "@/lib/finance/banks";
import type { CalendarDay, CalendarEvent } from "@/lib/finance/calc";
import type { BankId } from "@/lib/finance/types";
import { cn } from "@/lib/utils";
import { Panel } from "./panel";

const WEEKDAYS = ["D", "S", "T", "Q", "Q", "S", "S"];

/** Intensidade do gasto do dia: 4 níveis de dourado (mais escuro = gastou mais). */
function level(spent: number, max: number) {
  if (spent <= 0 || max <= 0) return 0;
  const r = spent / max;
  return r > 0.66 ? 4 : r > 0.4 ? 3 : r > 0.18 ? 2 : 1;
}
const LEVEL_BG = ["", "color-mix(in oklch, var(--primary) 12%, transparent)", "color-mix(in oklch, var(--primary) 24%, transparent)", "color-mix(in oklch, var(--primary) 40%, transparent)", "color-mix(in oklch, var(--primary) 60%, transparent)"];

function EventMark({ e }: { e: CalendarEvent }) {
  const color = e.bank ? bankColor(e.bank as BankId, e.color) : undefined;
  if (e.type === "due") return <span className="size-2 rounded-full ring-1 ring-white/70" style={{ background: color }} title={e.label} />;
  if (e.type === "closing") return <span className="size-2 rounded-full border-[1.5px] bg-transparent" style={{ borderColor: color }} title={e.label} />;
  if (e.type === "income") return <span className="size-2 rounded-full bg-income" title={e.label} />;
  return <span className="size-2 rounded-[2px] bg-muted-foreground/60" title={e.label} />;
}

const EVENT_LABEL: Record<CalendarEvent["type"], string> = { due: "Vencimento", closing: "Fechamento", bill: "Conta fixa", income: "Entrada" };

function DaySummary({ d }: { d: CalendarDay }) {
  return (
    <div className="flex w-60 flex-col gap-2 text-left">
      <p className="font-semibold first-letter:uppercase">{d.date.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}</p>
      <p>
        Gasto no dia: <Money value={d.spent} className="font-semibold" />
      </p>
      {d.events.length > 0 && (
        <ul className="flex flex-col gap-1">
          {d.events.map((e, i) => (
            <li key={i} className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <EventMark e={e} />
                {e.label}
              </span>
              {e.amount !== undefined && <Money value={e.amount} className="opacity-80" />}
            </li>
          ))}
        </ul>
      )}
      {d.entries.length > 0 && (
        <ul className="flex flex-col gap-0.5 border-t border-current/15 pt-2 opacity-90">
          {d.entries.slice(0, 4).map((e, i) => (
            <li key={i} className="flex justify-between gap-2">
              <span className="truncate">{e.tx.description}</span>
              <Money value={e.amount} />
            </li>
          ))}
          {d.entries.length > 4 && <li className="opacity-70">+ {d.entries.length - 4} gastos</li>}
        </ul>
      )}
    </div>
  );
}

export function MonthCalendar({ days, now }: { days: CalendarDay[]; now: Date }) {
  const [selected, setSelected] = React.useState<number | null>(null);
  const max = Math.max(...days.map((d) => d.spent));
  const lead = days[0].date.getDay();
  const isToday = (d: Date) => d.toDateString() === now.toDateString();
  const sel = selected !== null ? days[selected] : null;

  return (
    <Panel title="Calendário do mês" subtitle="Passe o mouse (ou toque) num dia para ver o resumo">
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-muted-foreground">
        {WEEKDAYS.map((w, i) => (
          <span key={i} className="pb-1">{w}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: lead }, (_, i) => <span key={`e${i}`} />)}
        {days.map((d, i) => {
          const lv = level(d.spent, max);
          return (
            <Tooltip key={i}>
              <TooltipTrigger
                render={
                  <button
                    type="button"
                    onClick={() => setSelected((s) => (s === i ? null : i))}
                    aria-label={`Dia ${i + 1}`}
                    aria-pressed={selected === i}
                    className={cn(
                      "relative flex aspect-square min-h-10 flex-col items-center justify-between rounded-xl border border-transparent p-1 text-sm transition-colors hover:border-primary/40",
                      isToday(d.date) && "border-primary font-semibold text-primary",
                      selected === i && "border-primary/60 ring-2 ring-primary/30",
                      d.date > now && "text-muted-foreground",
                    )}
                    style={{ background: LEVEL_BG[lv] }}
                  >
                    <span className={cn("leading-none", lv === 4 && !isToday(d.date) && "font-semibold")}>{i + 1}</span>
                    <span className="flex min-h-2 flex-wrap justify-center gap-0.5">
                      {d.events.slice(0, 3).map((e, k) => <EventMark key={k} e={e} />)}
                    </span>
                  </button>
                }
              />
              <TooltipContent side="top" className="hidden max-w-none p-3 text-xs sm:inline-flex">
                <DaySummary d={d} />
              </TooltipContent>
            </Tooltip>
          );
        })}
      </div>

      {sel && (
        <div className="mt-3 rounded-2xl border bg-muted/40 p-3 text-xs sm:hidden">
          <DaySummary d={sel} />
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1.5">
          Menos
          {[1, 2, 3, 4].map((l) => <span key={l} className="size-3 rounded-[4px]" style={{ background: LEVEL_BG[l] }} />)}
          Mais gasto
        </span>
        {(["due", "closing", "bill", "income"] as const).map((t) => (
          <span key={t} className="flex items-center gap-1.5">
            <EventMark e={{ type: t, label: EVENT_LABEL[t], bank: t === "due" || t === "closing" ? "nubank" : undefined }} />
            {EVENT_LABEL[t]}
          </span>
        ))}
      </div>
    </Panel>
  );
}
