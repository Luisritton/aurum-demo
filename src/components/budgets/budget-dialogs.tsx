"use client";

import * as React from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Field, MoneyField } from "@/components/cards/form-bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { categoryById, type CategoryId } from "@/lib/categories";
import { suggestBudgets } from "@/lib/finance/calc";
import { useFinance } from "@/lib/finance/use-finance";
import { formatBRL, parseBRL, toInputBRL } from "@/lib/format";

export type BudgetTarget = { key: string; title: string; description: string; current?: number; suggestion?: number };

/** Definir, mudar ou remover um limite (categoria, teto do mês ou meta de economia). */
function BudgetForm({ target, onDone }: { target: BudgetTarget; onDone: () => void }) {
  const f = useFinance()!;
  const [value, setValue] = React.useState(target.current ? toInputBRL(target.current) : target.suggestion ? toInputBRL(target.suggestion) : "");
  const n = parseBRL(value);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (n === null || n <= 0) return;
    f.actions.setBudget(target.key, n);
    toast.success(`${target.title}: ${formatBRL(n)}`);
    onDone();
  };
  const remove = () => {
    f.actions.setBudget(target.key, null);
    toast.success(`${target.title}: removido`);
    onDone();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{target.title}</DialogTitle>
        <DialogDescription>{target.description}</DialogDescription>
      </DialogHeader>
      <Field
        label="Valor por mês"
        error={value && (n === null || n <= 0) ? "Informe um valor maior que zero" : undefined}
        hint={target.suggestion && !target.current ? `Sugestão: ${formatBRL(target.suggestion)}` : undefined}
      >
        <MoneyField value={value} onChange={setValue} autoFocus ariaLabel="Valor por mês" />
      </Field>
      <DialogFooter className={target.current ? "sm:justify-between" : undefined}>
        {target.current !== undefined && (
          <Button type="button" variant="ghost" className="gap-1.5 text-expense hover:text-expense" onClick={remove}>
            <Trash2 className="size-4" /> Remover
          </Button>
        )}
        <div className="flex gap-2">
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancelar
          </Button>
          <Button type="submit" disabled={n === null || n <= 0} className="bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)]">
            Salvar
          </Button>
        </div>
      </DialogFooter>
    </form>
  );
}

export function BudgetDialog({ target, onClose }: { target: BudgetTarget | null; onClose: () => void }) {
  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">{target && <BudgetForm key={target.key} target={target} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

/** "Sugerir limites": média dos últimos meses por categoria, você escolhe quais aplicar. */
function SuggestForm({ onDone }: { onDone: () => void }) {
  const f = useFinance()!;
  const suggestions = React.useMemo(() => suggestBudgets(f.data, f.now), [f.data, f.now]);
  const [picked, setPicked] = React.useState<Set<CategoryId>>(() => new Set(suggestions.map((s) => s.key)));

  const apply = () => {
    const items = suggestions.filter((s) => picked.has(s.key)).map((s) => ({ key: s.key, amount: s.amount }));
    if (!items.length) return onDone();
    f.actions.setBudgets(items);
    toast.success(`${items.length} ${items.length === 1 ? "limite definido" : "limites definidos"}`, { description: "Dá para ajustar cada um depois." });
    onDone();
  };

  return (
    <div className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>Sugerir limites</DialogTitle>
        <DialogDescription>
          {suggestions.length
            ? `Média dos seus gastos ${suggestions[0].months === 1 ? "no último mês" : `nos últimos ${suggestions[0].months} meses`}, arredondada. Marque os que quer usar.`
            : "Ainda não há lançamentos de meses anteriores para calcular uma média. Use o app por um mês e tente de novo."}
        </DialogDescription>
      </DialogHeader>
      {suggestions.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {suggestions.map((s) => {
            const cat = categoryById(s.key);
            const Icon = cat.icon;
            const current = f.data.budgets.find((b) => b.key === s.key)?.amount;
            return (
              <li key={s.key}>
                <label className="flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-sm select-none">
                  <input
                    type="checkbox"
                    checked={picked.has(s.key)}
                    onChange={() =>
                      setPicked((p) => {
                        const n = new Set(p);
                        if (n.has(s.key)) n.delete(s.key);
                        else n.add(s.key);
                        return n;
                      })
                    }
                    className="size-4 accent-[var(--primary)]"
                  />
                  <Icon className="size-4" style={{ color: cat.color }} />
                  <span className="flex-1">{cat.label}</span>
                  {current !== undefined && <span className="text-xs text-muted-foreground line-through">{formatBRL(current)}</span>}
                  <span className="font-semibold">{formatBRL(s.amount)}</span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          {suggestions.length ? "Cancelar" : "Fechar"}
        </Button>
        {suggestions.length > 0 && (
          <Button onClick={apply} className="bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)]">
            Aplicar {picked.size}
          </Button>
        )}
      </DialogFooter>
    </div>
  );
}

export function SuggestDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">{open && <SuggestForm onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}
