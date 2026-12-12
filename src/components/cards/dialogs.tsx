"use client";

import * as React from "react";
import { Undo2 } from "lucide-react";
import { toast } from "sonner";

import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { openRefund } from "@/components/refunds/refund-dialog";
import { activeAccounts, cardBills, type Bill } from "@/lib/finance/calc";
import type { Account, CreditCard } from "@/lib/finance/types";
import { useFinance } from "@/lib/finance/use-finance";
import { formatBRL, parseBRL, toInputBRL } from "@/lib/format";
import { Field, MoneyField, inputClass } from "./form-bits";

const goldBtn = "bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)]";
const fmtDate = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "long" });

/* ---------- Pagar fatura ---------- */

function PayBillForm({ card, bill: start, onDone }: { card: CreditCard; bill: Bill; onDone: () => void }) {
  const f = useFinance()!;
  const accounts = activeAccounts(f.data);
  // Sempre a fatura atual (um reembolso lançado com a janela aberta já baixa o valor).
  const bill = cardBills(f.data, card, f.now).find((b) => b.due.getTime() === start.due.getTime()) ?? start;
  const [typed, setAmount] = React.useState<string | null>(null);
  const amount = typed ?? toInputBRL(bill.remaining);
  const [accountId, setAccountId] = React.useState(accounts.some((a) => a.id === card.payerAccountId) ? card.payerAccountId : accounts[0]?.id ?? "");
  const value = parseBRL(amount);
  const error = value === null || value <= 0 ? "Informe um valor" : value > bill.remaining + 0.001 ? `O máximo é ${formatBRL(bill.remaining)}` : undefined;
  const partial = value !== null && value < bill.remaining - 0.001;
  const acc = accounts.find((a) => a.id === accountId);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (error) return;
    const id = f.actions.payCardBill({ cardId: card.id, due: bill.due.getTime(), amount: value!, accountId, date: f.now });
    toast.success(partial ? "Pagamento parcial registrado" : `Fatura ${card.name} paga`, {
      description: `${formatBRL(value!)} saiu de ${acc?.name}.${partial ? ` Restam ${formatBRL(bill.remaining - value!)}.` : ""}`,
      action: { label: "Desfazer", onClick: () => f.actions.undoCardPayment(id) },
    });
    onDone();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>Pagar fatura {card.name}</DialogTitle>
        <DialogDescription>Vence em {fmtDate(bill.due)}.</DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-3 gap-2 rounded-2xl bg-muted/60 p-3 text-center text-xs">
        <div>
          <p className="text-muted-foreground">Total</p>
          <Money value={bill.amount} className="font-semibold" />
        </div>
        <div>
          <p className="text-muted-foreground">Já pago</p>
          <Money value={bill.paid} className="font-semibold" />
        </div>
        <div>
          <p className="text-muted-foreground">Em aberto</p>
          <Money value={bill.remaining} className="font-semibold text-primary" />
        </div>
      </div>
      <button
        type="button"
        onClick={() => {
          setAmount(null);
          openRefund({ source: `card:${card.id}`, billDue: bill.due.getTime() });
        }}
        className="-mt-1 flex w-fit items-center gap-1.5 text-xs font-medium text-primary hover:underline"
      >
        <Undo2 className="size-3.5" /> Teve reembolso nesta fatura?
      </button>
      <Field label="Valor a pagar" error={error} hint={partial ? `Pagamento parcial: a fatura fica com ${formatBRL(bill.remaining - (value ?? 0))} em aberto.` : "Valor total da fatura. Mude se for pagar só uma parte."}>
        <MoneyField value={amount} onChange={setAmount} invalid={!!error} autoFocus ariaLabel="Valor a pagar" />
      </Field>
      <Field label="Pagar com a conta" hint={acc ? `Saldo: ${formatBRL(acc.balance)}` : undefined}>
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
        <Button type="submit" className={goldBtn}>
          {partial ? "Pagar parte" : "Pagar fatura"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function PayBillDialog({ card, bill, onClose }: { card: CreditCard; bill: Bill | null; onClose: () => void }) {
  return (
    <Dialog open={!!bill} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">{bill && <PayBillForm card={card} bill={bill} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

/* ---------- Ajustar saldo ---------- */

function AdjustForm({ account, onDone }: { account: Account; onDone: () => void }) {
  const f = useFinance()!;
  const [value, setValue] = React.useState(toInputBRL(account.balance));
  const n = parseBRL(value);
  const delta = n === null ? 0 : n - account.balance;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (n === null) return;
    f.actions.adjustBalance(account.id, n);
    toast.success("Saldo ajustado", { description: `${account.name}: ${formatBRL(n)}. O ajuste ficou registrado.` });
    onDone();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>Ajustar saldo · {account.name}</DialogTitle>
        <DialogDescription>Use quando o saldo do app estiver diferente do aplicativo do banco.</DialogDescription>
      </DialogHeader>
      <Field
        label="Saldo correto"
        error={n === null ? "Informe o saldo (pode ser 0)" : undefined}
        hint={n !== null && Math.abs(delta) > 0.001 ? `Ajuste de ${delta > 0 ? "+" : "−"} ${formatBRL(Math.abs(delta))}` : "Igual ao saldo atual"}
      >
        <MoneyField value={value} onChange={setValue} invalid={n === null} autoFocus ariaLabel="Saldo correto" />
      </Field>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" className={goldBtn}>
          Ajustar saldo
        </Button>
      </DialogFooter>
    </form>
  );
}

export function AdjustBalanceDialog({ account, onClose }: { account: Account | null; onClose: () => void }) {
  return (
    <Dialog open={!!account} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">{account && <AdjustForm account={account} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

/* ---------- Transferência ---------- */

function TransferForm({ fromId, onDone }: { fromId?: string; onDone: () => void }) {
  const f = useFinance()!;
  const accounts = activeAccounts(f.data);
  const [from, setFrom] = React.useState(fromId ?? accounts[0]?.id ?? "");
  const [to, setTo] = React.useState(accounts.find((a) => a.id !== (fromId ?? accounts[0]?.id))?.id ?? "");
  const [amount, setAmount] = React.useState("");
  const [note, setNote] = React.useState("");
  const [tried, setTried] = React.useState(false);
  const n = parseBRL(amount);
  const errors = {
    amount: n === null || n <= 0 ? "Informe o valor" : undefined,
    to: from === to ? "Escolha contas diferentes" : undefined,
  };
  const fromAcc = accounts.find((a) => a.id === from);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errors.amount || errors.to) return;
    f.actions.transfer({ fromId: from, toId: to, amount: n!, date: f.now, note });
    toast.success("Transferência registrada", {
      description: `${formatBRL(n!)} de ${fromAcc?.name} para ${accounts.find((a) => a.id === to)?.name}. Não conta como gasto.`,
    });
    onDone();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>Transferir entre contas</DialogTitle>
        <DialogDescription>Mover dinheiro entre as suas contas não conta como gasto nem como entrada.</DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-2 gap-3">
        <Field label="De" hint={fromAcc ? `Saldo: ${formatBRL(fromAcc.balance)}` : undefined}>
          <select value={from} onChange={(e) => setFrom(e.target.value)} className={inputClass}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Para" error={tried ? errors.to : undefined}>
          <select value={to} onChange={(e) => setTo(e.target.value)} className={inputClass}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Valor" error={tried ? errors.amount : undefined}>
        <MoneyField value={amount} onChange={setAmount} invalid={tried && !!errors.amount} autoFocus ariaLabel="Valor da transferência" />
      </Field>
      <Field label="Observação (opcional)">
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: reserva para viagem" className={inputClass} />
      </Field>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" className={goldBtn}>
          Transferir
        </Button>
      </DialogFooter>
    </form>
  );
}

export function TransferDialog({ open, fromId, onClose }: { open: boolean; fromId?: string; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">{open && <TransferForm key={fromId ?? "x"} fromId={fromId} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

/* ---------- Confirmação (apagar) ---------- */

export function ConfirmDialog({ open, title, description, confirmLabel, onConfirm, onClose }: {
  open: boolean;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
