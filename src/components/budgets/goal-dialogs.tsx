"use client";

import * as React from "react";
import { toast } from "sonner";

import { Field, MoneyField, inputClass } from "@/components/cards/form-bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Goal } from "@/lib/finance/types";
import { useFinance } from "@/lib/finance/use-finance";
import { formatBRL, parseBRL, toInputBRL } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Cores das metas (mesma paleta validada das categorias + dourado). */
export const GOAL_COLORS = ["#d4a73a", "#3987e5", "#0ca30c", "#d95926", "#9085e9", "#d55181", "#199e70", "#e66767"];

const toMonthInput = (d?: Date) => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}` : "");
const toInputDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function GoalForm({ goal, onDone }: { goal?: Goal; onDone: () => void }) {
  const f = useFinance()!;
  const [name, setName] = React.useState(goal?.name ?? "");
  const [target, setTarget] = React.useState(goal ? toInputBRL(goal.target) : "");
  const [deadline, setDeadline] = React.useState(toMonthInput(goal?.deadline));
  const [color, setColor] = React.useState(goal?.color ?? GOAL_COLORS[0]);
  const [initial, setInitial] = React.useState("");
  const [tried, setTried] = React.useState(false);
  const n = parseBRL(target);
  const first = parseBRL(initial);
  const errors = {
    name: !name.trim() ? "Dê um nome (ex.: Viagem, Reserva)" : undefined,
    target: n === null || n <= 0 ? "Informe o valor da meta" : undefined,
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errors.name || errors.target) return;
    const [y, m] = deadline ? deadline.split("-").map(Number) : [0, 0];
    const values = { name: name.trim(), target: n!, deadline: deadline ? new Date(y, m - 1, 1) : undefined, color };
    if (goal) {
      f.actions.updateGoal(goal.id, values);
      toast.success("Meta atualizada");
    } else {
      const id = f.actions.addGoal(values);
      if (first && first > 0) f.actions.addContribution({ goalId: id, amount: first, date: f.now, note: "Valor inicial" });
      toast.success("Meta criada", { description: `${values.name}: ${formatBRL(n!)}` });
    }
    onDone();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{goal ? "Editar meta" : "Nova meta de economia"}</DialogTitle>
        <DialogDescription>Viagem, reserva de emergência, carro, curso… Você registra o que for guardando.</DialogDescription>
      </DialogHeader>
      <Field label="Nome" error={tried ? errors.name : undefined}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Viagem para o Chile" autoFocus className={inputClass} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Quanto quer juntar" error={tried ? errors.target : undefined}>
          <MoneyField value={target} onChange={setTarget} ariaLabel="Valor da meta" invalid={tried && !!errors.target} />
        </Field>
        <Field label="Até quando (opcional)">
          <input type="month" value={deadline} onChange={(e) => setDeadline(e.target.value)} className={inputClass} />
        </Field>
      </div>
      {!goal && (
        <Field label="Já tem algum valor guardado? (opcional)">
          <MoneyField value={initial} onChange={setInitial} ariaLabel="Valor já guardado" />
        </Field>
      )}
      <Field label="Cor">
        <div className="flex flex-wrap gap-2">
          {GOAL_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              aria-label={`Cor ${c}`}
              aria-pressed={color === c}
              className={cn("size-8 rounded-full ring-offset-2 ring-offset-background transition-transform", color === c && "scale-110 ring-2 ring-foreground/60")}
              style={{ background: c }}
            />
          ))}
        </div>
      </Field>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" className="bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)]">
          {goal ? "Salvar alterações" : "Criar meta"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function GoalFormDialog({ open, goal, onClose }: { open: boolean; goal?: Goal; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">{open && <GoalForm key={goal?.id ?? "new"} goal={goal} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

/** Registrar um aporte ("guardei R$ X") ou uma retirada. */
function ContributionForm({ goal, onDone }: { goal: Goal; onDone: () => void }) {
  const f = useFinance()!;
  const [kind, setKind] = React.useState<"in" | "out">("in");
  const [amount, setAmount] = React.useState("");
  const [date, setDate] = React.useState(toInputDate(f.now));
  const [note, setNote] = React.useState("");
  const n = parseBRL(amount);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (n === null || n <= 0) return;
    const [y, m, d] = date.split("-").map(Number);
    f.actions.addContribution({ goalId: goal.id, amount: kind === "in" ? n : -n, date: new Date(y, m - 1, d, 12), note: note.trim() || undefined });
    toast.success(kind === "in" ? `${formatBRL(n)} guardados em ${goal.name}` : `${formatBRL(n)} retirados de ${goal.name}`);
    onDone();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{goal.name}</DialogTitle>
        <DialogDescription>Registre quanto você guardou (ou tirou) desta meta.</DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
        {(
          [
            ["in", "Guardei"],
            ["out", "Retirei"],
          ] as const
        ).map(([v, l]) => (
          <button key={v} type="button" onClick={() => setKind(v)} className={cn("rounded-lg py-1.5 text-sm font-medium text-muted-foreground", kind === v && "bg-card text-foreground shadow-sm")}>
            {l}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Valor">
          <MoneyField value={amount} onChange={setAmount} autoFocus ariaLabel="Valor do aporte" />
        </Field>
        <Field label="Data">
          <input type="date" value={date} max={toInputDate(f.now)} onChange={(e) => setDate(e.target.value)} className={inputClass} />
        </Field>
      </div>
      <Field label="Observação (opcional)">
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: sobra de novembro" className={inputClass} />
      </Field>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" disabled={n === null || n <= 0} className="bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)]">
          Salvar
        </Button>
      </DialogFooter>
    </form>
  );
}

export function ContributionDialog({ goal, onClose }: { goal: Goal | null; onClose: () => void }) {
  return (
    <Dialog open={!!goal} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">{goal && <ContributionForm key={goal.id} goal={goal} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}
