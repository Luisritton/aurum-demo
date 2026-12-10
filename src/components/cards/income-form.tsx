"use client";

import * as React from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { activeAccounts } from "@/lib/finance/calc";
import type { ExpectedIncome } from "@/lib/finance/types";
import { useFinance } from "@/lib/finance/use-finance";
import { formatBRL, parseBRL, toInputBRL } from "@/lib/format";
import { Field, MoneyField, inputClass } from "./form-bits";

/** Cadastro/edição de uma entrada prevista (salário, freela fixo, aluguel recebido…). */
function IncomeForm({ income, onDone }: { income?: ExpectedIncome; onDone: () => void }) {
  const f = useFinance()!;
  const accounts = activeAccounts(f.data);
  const [name, setName] = React.useState(income?.name ?? "Salário");
  const [amount, setAmount] = React.useState(income ? toInputBRL(income.amount) : "");
  const [day, setDay] = React.useState(String(income?.day ?? 5));
  const [accountId, setAccountId] = React.useState(income?.accountId || accounts[0]?.id || "");
  const [tried, setTried] = React.useState(false);
  const n = parseBRL(amount);
  const d = Number(day);
  const errors = {
    name: !name.trim() ? "Dê um nome" : undefined,
    amount: n === null || n <= 0 ? "Informe o valor" : undefined,
    day: !Number.isInteger(d) || d < 1 || d > 31 ? "Dia de 1 a 31" : undefined,
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    const values = { name: name.trim(), amount: n!, day: d, accountId };
    if (income) {
      f.actions.updateIncome(income.id, values);
      toast.success("Entrada atualizada");
    } else {
      f.actions.addIncome(values);
      toast.success("Entrada cadastrada", { description: `${values.name}: ${formatBRL(n!)} todo dia ${d}.` });
    }
    onDone();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{income ? "Editar entrada prevista" : "Nova entrada prevista"}</DialogTitle>
        <DialogDescription>O que cai todo mês. Entra na conta do &quot;disponível no mês&quot; e na previsão.</DialogDescription>
      </DialogHeader>
      <Field label="Nome" error={tried ? errors.name : undefined}>
        <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Salário fixo" error={tried ? errors.amount : undefined} hint="Aparece como renda na tela inicial. O que cair de verdade você confirma no Recebi.">
          <MoneyField value={amount} onChange={setAmount} invalid={tried && !!errors.amount} autoFocus ariaLabel="Salário fixo" />
        </Field>
        <Field label="Cai todo dia" error={tried ? errors.day : undefined}>
          <input value={day} onChange={(e) => setDay(e.target.value.replace(/\D/g, "").slice(0, 2))} inputMode="numeric" className={inputClass} />
        </Field>
      </div>
      <Field label="Em qual conta">
        <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className={inputClass}>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </Field>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" className="bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)]">
          Salvar
        </Button>
      </DialogFooter>
    </form>
  );
}

export function IncomeFormDialog({ open, income, onClose }: { open: boolean; income?: ExpectedIncome; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">{open && <IncomeForm key={income?.id ?? "new"} income={income} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}
