"use client";

import * as React from "react";

import { useAppState } from "@/lib/app-state";
import { formatBRL } from "@/lib/format";
import { cn } from "@/lib/utils";

type MoneyProps = {
  value: number;
  compact?: boolean;
  /** Pinta de verde (positivo) ou vermelho (negativo) e mostra o sinal. */
  signed?: boolean;
  /** Anima o número contando até o valor (para os valores em destaque). */
  animate?: boolean;
  className?: string;
};

function useCountUp(target: number, enabled: boolean) {
  const [shown, setShown] = React.useState(target);
  const from = React.useRef(target);

  React.useEffect(() => {
    if (!enabled) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = from.current;
    const t0 = performance.now();
    const duration = reduce ? 0 : 900;
    let raf = 0;
    const tick = (t: number) => {
      const p = duration === 0 ? 1 : Math.min(1, (t - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(start + (target - start) * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
      else from.current = target;
    };
    raf = requestAnimationFrame(tick);
    // Garantia: se a aba estiver em segundo plano (sem quadros de animação), mostra o valor final mesmo assim.
    const done = setTimeout(() => {
      cancelAnimationFrame(raf);
      setShown(target);
      from.current = target;
    }, duration + 100);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(done);
    };
  }, [target, enabled]);

  return enabled ? shown : target;
}

/** Mostra um valor em reais. No modo privacidade, troca por "R$ ••••". */
export function Money({ value, compact, signed, animate, className }: MoneyProps) {
  const { privacy } = useAppState();
  const shown = useCountUp(value, !!animate && !privacy);
  const tone = signed ? (value >= 0 ? "text-income" : "text-expense") : undefined;
  const text = formatBRL(signed ? Math.abs(shown) : shown, compact);
  const sign = signed ? (value >= 0 ? "+ " : "− ") : "";

  return (
    <span className={cn("money whitespace-nowrap", tone, className)}>
      {privacy ? (
        <span aria-label="Valor oculto" className="select-none">
          R$ <span className="tracking-[0.15em]">••••</span>
        </span>
      ) : (
        <>
          {sign}
          {text}
        </>
      )}
    </span>
  );
}
