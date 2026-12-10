"use client";

import * as React from "react";
import { Check, Plus, X } from "lucide-react";

import { inputClass } from "@/components/cards/form-bits";
import { splitByWeights, splitEqually } from "@/lib/finance/splits";
import type { Person, SplitShare } from "@/lib/finance/types";
import { useFinance } from "@/lib/finance/use-finance";
import { formatBRL, parseBRL, toInputBRL } from "@/lib/format";
import { cn } from "@/lib/utils";

export type SplitMode = "equal" | "values" | "percent";
/** Quem participa (null = você), jeito de dividir e os valores digitados. */
export type SplitDraft = { participants: (string | null)[]; mode: SplitMode; custom: Record<string, string> };

const keyOf = (id: string | null) => id ?? "eu";

export const emptyDraft = (withMe = true): SplitDraft => ({ participants: withMe ? [null] : [], mode: "equal", custom: {} });

/** Rascunho a partir de uma divisão salva (para editar). */
export function draftFromShares(shares: SplitShare[], total: number): SplitDraft {
  const amounts = shares.map((s) => s.amount);
  const equal = splitEqually(total, shares.length);
  const isEqual = amounts.every((a, i) => Math.abs(a - equal[i]) < 0.011) || new Set(amounts).size === 1;
  return {
    participants: shares.map((s) => s.personId),
    mode: isEqual ? "equal" : "values",
    custom: isEqual ? {} : Object.fromEntries(shares.map((s) => [keyOf(s.personId), toInputBRL(s.amount)])),
  };
}

/** Calcula a parte de cada um. Devolve erro quando os valores não fecham com o total. */
export function computeShares(total: number, d: SplitDraft): { shares: SplitShare[]; error?: string } {
  const ids = d.participants;
  if (!ids.length) return { shares: [], error: "Escolha quem participa" };
  if (!(total > 0)) return { shares: [], error: undefined };
  if (d.mode === "equal") {
    const parts = splitEqually(total, ids.length);
    return { shares: ids.map((personId, i) => ({ personId, amount: parts[i] })) };
  }
  const nums = ids.map((id) => parseBRL(d.custom[keyOf(id)] ?? "") ?? 0);
  if (d.mode === "percent") {
    const sum = nums.reduce((s, v) => s + v, 0);
    if (Math.abs(sum - 100) > 0.01) return { shares: [], error: `As porcentagens somam ${sum.toLocaleString("pt-BR")}%, precisam somar 100%` };
    const parts = splitByWeights(total, nums);
    return { shares: ids.map((personId, i) => ({ personId, amount: parts[i] })) };
  }
  const sum = Math.round(nums.reduce((s, v) => s + v, 0) * 100) / 100;
  const diff = Math.round((total - sum) * 100) / 100;
  if (Math.abs(diff) > 0.009) return { shares: [], error: diff > 0 ? `Faltam ${formatBRL(diff)} para fechar o total` : `Passou ${formatBRL(-diff)} do total` };
  return { shares: ids.map((personId, i) => ({ personId, amount: nums[i] })) };
}

/** Escolha de pessoas (com "+ pessoa" na hora). */
export function PeoplePicker({
  selected,
  onToggle,
  includeMe = true,
  meLabel = "Você",
  only,
}: {
  selected: (string | null)[];
  onToggle: (id: string | null) => void;
  includeMe?: boolean;
  meLabel?: string;
  /** Limita às pessoas deste grupo. */
  only?: string[];
}) {
  const f = useFinance()!;
  const [adding, setAdding] = React.useState(false);
  const [name, setName] = React.useState("");
  const people: Person[] = only ? f.data.people.filter((p) => only.includes(p.id)) : f.data.people;

  const add = () => {
    const n = name.trim();
    if (!n) return setAdding(false);
    const existing = f.data.people.find((p) => p.name.toLocaleLowerCase("pt-BR") === n.toLocaleLowerCase("pt-BR"));
    const id = existing?.id ?? f.actions.addPerson(n);
    if (!selected.includes(id)) onToggle(id);
    setName("");
    setAdding(false);
  };

  const chip = (id: string | null, label: string) => {
    const on = selected.includes(id);
    return (
      <button
        key={keyOf(id)}
        type="button"
        onClick={() => onToggle(id)}
        aria-pressed={on}
        className={cn(
          "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors",
          on ? "border-primary/50 bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted",
        )}
      >
        {on && <Check className="size-3.5 text-primary" />}
        {label}
      </button>
    );
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {includeMe && chip(null, meLabel)}
      {people.map((p) => chip(p.id, p.name))}
      {adding ? (
        <span className="inline-flex items-center gap-1">
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
              if (e.key === "Escape") setAdding(false);
            }}
            onBlur={add}
            placeholder="Nome"
            className={cn(inputClass, "h-8 w-32 rounded-full")}
          />
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setAdding(false)} aria-label="Cancelar" className="text-muted-foreground">
            <X className="size-4" />
          </button>
        </span>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className="inline-flex h-8 items-center gap-1 rounded-full border border-dashed px-3 text-sm text-primary hover:bg-muted">
          <Plus className="size-3.5" /> Pessoa
        </button>
      )}
    </div>
  );
}

/** Editor da divisão: quem participa + partes iguais, valores ou porcentagem. */
export function SplitEditor({ total, draft, onChange, only, hint }: { total: number; draft: SplitDraft; onChange: (d: SplitDraft) => void; only?: string[]; hint?: string }) {
  const f = useFinance()!;
  const toggle = (id: string | null) =>
    onChange({ ...draft, participants: draft.participants.includes(id) ? draft.participants.filter((x) => x !== id) : [...draft.participants, id] });
  const { shares, error } = computeShares(total, draft);
  const name = (id: string | null) => (id === null ? "Você" : (f.data.people.find((p) => p.id === id)?.name ?? "?"));

  return (
    <div className="flex flex-col gap-3">
      <PeoplePicker selected={draft.participants} onToggle={toggle} only={only} />
      {hint && <p className="-mt-1 text-[11px] text-muted-foreground">{hint}</p>}
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
        {(
          [
            ["equal", "Partes iguais"],
            ["values", "Valores"],
            ["percent", "%"],
          ] as const
        ).map(([v, l]) => (
          <button
            key={v}
            type="button"
            onClick={() => onChange({ ...draft, mode: v, custom: {} })}
            className={cn("rounded-lg py-1.5 text-xs font-medium text-muted-foreground", draft.mode === v && "bg-card text-foreground shadow-sm")}
          >
            {l}
          </button>
        ))}
      </div>
      {draft.participants.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {draft.participants.map((id) => {
            const k = keyOf(id);
            const part = shares.find((s) => s.personId === id)?.amount;
            return (
              <li key={k} className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{name(id)}</span>
                {draft.mode === "equal" ? (
                  <span className="font-medium tabular-nums">{part !== undefined ? formatBRL(part) : "—"}</span>
                ) : (
                  <span className="flex items-center gap-2">
                    {draft.mode === "percent" && part !== undefined && <span className="text-xs text-muted-foreground tabular-nums">{formatBRL(part)}</span>}
                    <span className="relative">
                      {draft.mode === "values" && <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs text-muted-foreground">R$</span>}
                      <input
                        inputMode="decimal"
                        value={draft.custom[k] ?? ""}
                        onChange={(e) => onChange({ ...draft, custom: { ...draft.custom, [k]: e.target.value } })}
                        placeholder={draft.mode === "percent" ? "0" : "0,00"}
                        aria-label={`Parte de ${name(id)}`}
                        className={cn(inputClass, "h-8 w-28 text-right", draft.mode === "values" && "pl-8", draft.mode === "percent" && "pr-7")}
                      />
                      {draft.mode === "percent" && <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-muted-foreground">%</span>}
                    </span>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {error && total > 0 && <p className="text-[11px] text-expense">{error}</p>}
    </div>
  );
}
