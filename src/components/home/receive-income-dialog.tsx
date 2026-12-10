"use client";

import * as React from "react";
import { toast } from "sonner";

import { Field, MoneyField, inputClass } from "@/components/cards/form-bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { activeAccounts, type Upcoming } from "@/lib/finance/calc";
import { useFinance } from "@/lib/finance/use-finance";
import { formatBRL, parseBRL, toInputBRL } from "@/lib/format";

const toInputDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function ReceiveForm({ item, onDone }: { item: Upcoming; onDone: () => void }) {
  const f = useFinance()!;
  const accounts = activeAccounts(f.data);
  const [amount, setAmount] = React.useState(toInputBRL(item.amount));
  const [accountId, setAccountId] = React.useState(item.accountId || accounts[0]?.id || "");
  // Data: o dia previsto, mas nunca no futuro (se marcou antes, vale hoje).
  const [date, setDate] = React.useState(toInputDate(item.date > f.now ? f.now : item.date));
  const [inBalance, setInBalance] = React.useState(false);
  const n = parseBRL(amount);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (n === null || n <= 0 || !item.incomeId) return;
    const [y, m, d] = date.split("-").map(Number);
    const key = f.actions.receiveIncome({ incomeId: item.incomeId, amount: n, accountId, date: new Date(y, m - 1, d, 12), forMonth: item.date, alreadyInBalance: inBalance });
    toast.success(`${item.label} recebido`, {
      description: inBalance
        ? `${formatBRL(n)} registrado. O saldo não mudou, porque já estava nele.`
        : `${formatBRL(n)} entrou em ${accounts.find((a) => a.id === accountId)?.name}.`,
      action: { label: "Desfazer", onClick: () => f.actions.undoReceiveIncome(key) },
    });
    onDone();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>Recebi: {item.label}</DialogTitle>
        <DialogDescription>Confira o valor que caiu. Se veio diferente do previsto, é só mudar.</DialogDescription>
      </DialogHeader>
      <Field label="Valor recebido" error={n === null || n <= 0 ? "Informe o valor" : undefined} hint={n !== null && Math.abs(n - item.amount) > 0.001 ? `Salário fixo: ${formatBRL(item.amount)}. A renda da tela inicial continua usando o fixo.` : undefined}>
        <MoneyField value={amount} onChange={setAmount} autoFocus ariaLabel="Valor recebido" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Caiu na conta">
          <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className={inputClass}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Data">
          <input type="date" value={date} max={toInputDate(f.now)} onChange={(e) => setDate(e.target.value)} className={inputClass} />
        </Field>
      </div>
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm select-none">
        <input type="checkbox" checked={inBalance} onChange={(e) => setInBalance(e.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" />
        <span>
          Esse valor já está no saldo da conta
          <span className="block text-[11px] text-muted-foreground">Marque se você informou o saldo depois de receber. Assim o app registra o salário, mas não soma de novo.</span>
        </span>
      </label>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" className="bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)]">
          Confirmar
        </Button>
      </DialogFooter>
    </form>
  );
}

export function ReceiveIncomeDialog({ item, onClose }: { item: Upcoming | null; onClose: () => void }) {
  return (
    <Dialog open={!!item} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">{item && <ReceiveForm item={item} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}
