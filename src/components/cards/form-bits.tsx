"use client";

import { Check } from "lucide-react";

import { BANKS, bankGradient, bankTextColor } from "@/lib/finance/banks";
import type { BankId } from "@/lib/finance/types";
import { cn } from "@/lib/utils";

/** Rótulo + campo + mensagem de ajuda/erro. */
export function Field({ label, hint, error, children, className }: {
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("flex flex-col gap-1.5", className)}>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
      {error ? <span className="text-[11px] text-expense">{error}</span> : hint ? <span className="text-[11px] text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

export const inputClass =
  "h-10 w-full rounded-lg border border-input bg-transparent px-3 text-sm outline-none transition-colors focus:border-ring focus:ring-3 focus:ring-ring/30 dark:bg-input/30 aria-invalid:border-expense";

/** Campo de dinheiro com "R$" na frente. */
export function MoneyField({ value, onChange, invalid, autoFocus, ariaLabel }: {
  value: string;
  onChange: (v: string) => void;
  invalid?: boolean;
  autoFocus?: boolean;
  ariaLabel?: string;
}) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">R$</span>
      <input
        inputMode="decimal"
        placeholder="0,00"
        value={value}
        autoFocus={autoFocus}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        onChange={(e) => onChange(e.target.value)}
        className={cn(inputClass, "money pl-9")}
      />
    </div>
  );
}

/** Escolha do banco: modelos prontos com a cor de cada um + "Personalizado" com seletor de cor. */
export function BankPicker({ value, color, onChange, onColorChange }: {
  value: BankId;
  color?: string;
  onChange: (b: BankId) => void;
  onColorChange: (c: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-5 gap-1.5">
        {BANKS.map((b) => {
          const active = value === b.id;
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => onChange(b.id)}
              title={b.name}
              aria-pressed={active}
              className={cn(
                "group flex flex-col items-center gap-1 rounded-xl border p-1.5 text-[10px] leading-tight font-medium transition-colors",
                active ? "border-primary/60 bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted",
              )}
            >
              <span
                className="grid h-5 w-8 place-items-center rounded-[5px] shadow-sm"
                style={{
                  background: b.id === "outro" ? "conic-gradient(from 0deg,#e5484d,#f5a524,#30a46c,#0091ff,#8e4ec6,#e5484d)" : bankGradient(b.id),
                  color: bankTextColor(b.id),
                }}
              >
                {active && <Check className="size-3" />}
              </span>
              <span className="w-full truncate text-center">{b.id === "outro" ? "Outra cor" : b.name.replace("Banco do Brasil", "BB")}</span>
            </button>
          );
        })}
      </div>
      {value === "outro" && (
        <div className="flex items-center gap-2 rounded-xl border p-2">
          <input
            type="color"
            value={color ?? "#8a7350"}
            onChange={(e) => onColorChange(e.target.value)}
            aria-label="Cor personalizada"
            className="h-8 w-10 cursor-pointer rounded-md border-0 bg-transparent p-0"
          />
          <span className="text-xs text-muted-foreground">Escolha a cor do cartão ou da conta</span>
        </div>
      )}
    </div>
  );
}
