import { ArrowDownRight, ArrowUpRight, CalendarRange, Sparkles } from "lucide-react";

import { Money } from "@/components/money";
import type { WeekSummary } from "@/lib/finance/calc";
import { cn } from "@/lib/utils";

export function InsightBanner({ text, tone }: { text: string; tone: "good" | "bad" | "neutral" }) {
  return (
    <div
      className={cn(
        "flex h-full items-center gap-3 rounded-2xl border px-4 py-3 text-sm",
        tone === "good" && "border-income/25 bg-income/8",
        tone === "bad" && "border-warning/30 bg-warning/10",
        tone === "neutral" && "bg-card",
      )}
    >
      <Sparkles className="size-4 shrink-0 text-primary" />
      <p>
        <span className="font-medium">Destaque do mês: </span>
        <span className="text-muted-foreground">{text}</span>
      </p>
    </div>
  );
}

/** Resumo da semana: domingo até hoje × mesmo trecho da semana anterior. */
export function WeekBanner({ w }: { w: WeekSummary }) {
  const up = (w.deltaPct ?? 0) > 0;
  return (
    <div className="flex h-full items-center gap-3 rounded-2xl border bg-card px-4 py-3 text-sm">
      <CalendarRange className="size-4 shrink-0 text-primary" />
      <p>
        <span className="font-medium">Nesta semana: </span>
        <Money value={w.total} className="font-semibold" />
        {w.deltaPct !== null && (
          <span className="text-muted-foreground">
            ,{" "}
            <span className={cn("inline-flex items-center font-medium", up ? "text-expense" : "text-income")}>
              {up ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
              {Math.abs(Math.round(w.deltaPct))}% {up ? "a mais" : "a menos"}
            </span>{" "}
            que no mesmo período da semana passada
          </span>
        )}
      </p>
    </div>
  );
}
