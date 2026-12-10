import * as React from "react";

import { cn } from "@/lib/utils";

export const APP_NAME = "Aurum";

/**
 * Marca do Aurum: o "A" com o arco, redesenhado em vetor a partir da identidade visual
 * do usuário (docs/brand/aurum-identidade.webp), para ficar nítido em qualquer tamanho.
 */
export function LogoMark({ className }: { className?: string }) {
  const id = React.useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 690 573" className={className} aria-hidden>
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f7d774" />
          <stop offset="0.45" stopColor="#e2b24a" />
          <stop offset="0.78" stopColor="#c18a2c" />
          <stop offset="1" stopColor="#e8bd55" />
        </linearGradient>
      </defs>
      <g fill={`url(#g${id})`}>
        {/* corpo do A (perna esquerda, ponta e parte de cima da perna direita) */}
        <path d="M358 20 L512 278 L405 293 L352 205 L272 346 L108 442 Z" />
        {/* perna direita, abaixo do arco */}
        <path d="M452 381 L549 344 L673 549 L551 549 Z" />
        {/* arco que atravessa o A */}
        <path d="M35 549 C180 415 420 290 657 323 C470 305 310 390 218 549 Z" />
      </g>
    </svg>
  );
}

/** Logo completo: ícone em placa escura (igual ao ícone do app) + nome AURUM. */
export function Logo({ collapsed, className }: { collapsed?: boolean; className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <div className="relative grid size-8 shrink-0 place-items-center rounded-[10px] bg-[radial-gradient(120%_120%_at_30%_20%,#3a2c16,#0c0a07_70%)] shadow-[0_4px_16px_-6px] shadow-gold-500/60 ring-1 ring-gold-500/40">
        <LogoMark className="h-[17px] w-[20px]" />
      </div>
      {!collapsed && (
        <span className="text-gold-gradient text-[17px] font-medium tracking-[0.22em]">{APP_NAME.toUpperCase()}</span>
      )}
    </div>
  );
}
