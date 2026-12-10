"use client";

import * as React from "react";
import { toast } from "sonner";

import { Field, MoneyField, inputClass } from "@/components/cards/form-bits";
import { DebtPayForm } from "@/components/installments/debt-dialogs";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { activeAccounts, activeCards } from "@/lib/finance/calc";
import type { FixedBill } from "@/lib/finance/types";
import { useFinance } from "@/lib/finance/use-finance";
import { formatBRL, parseBRL, toInputBRL } from "@/lib/format";

const toInputDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export type PayTarget = { bill: FixedBill; due: Date };

function PayForm({ target, onDone }: { target: PayTarget; onDone: () => void }) {
  const f = useFinance()!;
  const { bill, due } = target;
  const accounts = activeAccounts(f.data);
  const cards = activeCards(f.data);
  // Conta variável: o campo começa vazio para você digitar o valor real.
  const [amount, setAmount] = React.useState(bill.variable ? "" : toInputBRL(bill.amount));
  const [payWith, setPayWith] = React.useState(bill.cardId ? `card:${bill.cardId}` : `account:${bill.accountId || accounts[0]?.id || ""}`);
  const [date, setDate] = React.useState(toInputDate(due > f.now ? f.now : due));
  const [inBalance, setInBalance] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const n = parseBRL(amount);
  const isCard = payWith.startsWith("card:");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (n === null || n <= 0) return setError(bill.variable ? "Informe o valor real desta conta." : "Informe o valor.");
    const [y, m, d] = date.split("-").map(Number);
    const [kind, id] = payWith.split(":");
    const r = f.actions.payFixedBill({
      billId: bill.id,
      forMonth: due,
      amount: n,
      date: new Date(y, m - 1, d, 12),
      accountId: kind === "account" ? id : undefined,
      cardId: kind === "card" ? id : undefined,
      inBalance,
    });
    if (r.error) return setError(r.error);
    toast.success(isCard ? `${bill.name} lançada na fatura` : `${bill.name} paga`, {
      description: inBalance ? `${formatBRL(n)} · ${isCard ? "já estava na fatura" : "já estava no saldo (o saldo não mudou)"}` : `${formatBRL(n)} registrado.`,
    });
    onDone();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>
          {isCard ? "Lançar" : "Pagar"}: {bill.name}
        </DialogTitle>
        <DialogDescription>
          Vence dia {due.getDate()}/{String(due.getMonth() + 1).padStart(2, "0")}.{bill.variable ? " O valor muda todo mês: confira na conta." : ""}
        </DialogDescription>
      </DialogHeader>
      <Field label={bill.variable ? "Valor real deste mês" : "Valor"} hint={bill.variable ? `Estimativa: ${formatBRL(bill.amount)}` : undefined}>
        <MoneyField value={amount} onChange={setAmount} autoFocus ariaLabel="Valor pago" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={isCard ? "Cartão" : "Pago com"}>
          <select value={payWith} onChange={(e) => setPayWith(e.target.value)} className={inputClass}>
            {accounts.map((a) => (
              <option key={a.id} value={`account:${a.id}`}>
                Conta {a.name}
              </option>
            ))}
            {cards.map((c) => (
              <option key={c.id} value={`card:${c.id}`}>
                Cartão {c.name}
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
          {isCard ? "Já está no valor usado do cartão" : "Já está no saldo da conta (só para registrar)"}
          <span className="block text-[11px] text-muted-foreground">
            {isCard ? "Marque se você já contou esta cobrança ao ajustar o valor usado." : "Marque se você pagou antes de informar o saldo no app. O saldo não muda."}
          </span>
        </span>
      </label>
      {error && <p className="rounded-xl bg-expense/10 px-3 py-2 text-sm text-expense">{error}</p>}
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" className="bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)]">
          {isCard ? "Lançar na fatura" : "Marcar como paga"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function PayFixedBillDialog({ target, onClose }: { target: PayTarget | null; onClose: () => void }) {
  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        {/* Parcelamento com pessoa tem a própria janela (escolhe quantas parcelas pagar). */}
        {target && (target.bill.person ? <DebtPayForm key={target.bill.id} bill={target.bill} onDone={onClose} /> : <PayForm key={target.bill.id} target={target} onDone={onClose} />)}
      </DialogContent>
    </Dialog>
  );
}
