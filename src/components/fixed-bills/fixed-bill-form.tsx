"use client";

import * as React from "react";
import { toast } from "sonner";

import { Field, MoneyField, inputClass } from "@/components/cards/form-bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { pickerCategories, type CategoryId } from "@/lib/categories";
import { activeAccounts, activeCards } from "@/lib/finance/calc";
import type { FixedBill } from "@/lib/finance/types";
import { useFinance } from "@/lib/finance/use-finance";
import { formatBRL, parseBRL, toInputBRL } from "@/lib/format";
import { cn } from "@/lib/utils";

const toMonthInput = (d?: Date) => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}` : "");

function FixedBillForm({ bill, onDone }: { bill?: FixedBill; onDone: () => void }) {
  const f = useFinance()!;
  const accounts = activeAccounts(f.data);
  const cards = activeCards(f.data);

  const [name, setName] = React.useState(bill?.name ?? "");
  const [category, setCategory] = React.useState<CategoryId>(bill?.categoryId && bill.categoryId !== "anterior" ? bill.categoryId : "contas");
  const [amount, setAmount] = React.useState(bill ? toInputBRL(bill.amount) : "");
  const [variable, setVariable] = React.useState(!!bill?.variable);
  const [day, setDay] = React.useState(String(bill?.dueDay ?? ""));
  const [payWith, setPayWith] = React.useState(bill ? (bill.cardId ? `card:${bill.cardId}` : `account:${bill.accountId}`) : accounts[0] ? `account:${accounts[0].id}` : "");
  const [autoLaunch, setAutoLaunch] = React.useState(bill?.autoLaunch !== false);
  const [endMonth, setEndMonth] = React.useState(toMonthInput(bill?.endDate));
  const [tried, setTried] = React.useState(false);

  const isCard = payWith.startsWith("card:");
  const n = parseBRL(amount);
  const d = Number(day);
  const errors = {
    name: !name.trim() ? "Dê um nome (ex.: Aluguel, Netflix)" : undefined,
    amount: n === null || n <= 0 ? (variable ? "Informe uma estimativa" : "Informe o valor") : undefined,
    day: !Number.isInteger(d) || d < 1 || d > 31 ? "Dia de 1 a 31" : undefined,
    payWith: !payWith ? "Cadastre uma conta ou cartão primeiro" : undefined,
  };
  const err = (k: keyof typeof errors) => (tried ? errors[k] : undefined);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    const [kind, id] = payWith.split(":");
    const [ey, em] = endMonth ? endMonth.split("-").map(Number) : [0, 0];
    const values = {
      name: name.trim(),
      categoryId: category,
      amount: n!,
      variable,
      dueDay: d,
      accountId: kind === "account" ? id : "",
      cardId: kind === "card" ? id : undefined,
      autoLaunch: kind === "card" ? autoLaunch : true,
      endDate: endMonth ? new Date(ey, em - 1, 1) : undefined,
    };
    if (bill) {
      f.actions.updateFixedBill(bill.id, values);
      toast.success("Conta fixa atualizada");
    } else {
      f.actions.addFixedBill({ ...values, paused: false });
      toast.success("Conta fixa cadastrada", { description: `${values.name}: ${variable ? "cerca de " : ""}${formatBRL(n!)} todo dia ${d}.` });
    }
    onDone();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{bill ? "Editar conta fixa" : "Nova conta fixa"}</DialogTitle>
        <DialogDescription>Aluguel, luz, internet, academia, assinaturas… tudo o que vence todo mês.</DialogDescription>
      </DialogHeader>

      <Field label="Nome" error={err("name")}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Aluguel" autoFocus className={inputClass} aria-invalid={!!err("name") || undefined} />
      </Field>

      <div className="flex flex-col gap-2">
        <span className="text-xs font-medium text-muted-foreground">Categoria</span>
        <div className="grid grid-cols-4 gap-2">
          {pickerCategories(category).map(({ id, label, icon: Icon, color }) => (
            <button
              key={id}
              type="button"
              onClick={() => setCategory(id)}
              aria-pressed={category === id}
              className={cn(
                "flex flex-col items-center gap-1.5 rounded-xl border p-2 text-[11px] font-medium text-muted-foreground transition-colors",
                category === id ? "border-primary/50 bg-accent text-accent-foreground" : "hover:bg-muted",
              )}
            >
              <Icon className="size-4" style={{ color }} />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label={variable ? "Valor estimado" : "Valor"} error={err("amount")}>
          <MoneyField value={amount} onChange={setAmount} invalid={!!err("amount")} ariaLabel={variable ? "Valor estimado" : "Valor"} />
        </Field>
        <Field label="Vence todo dia" error={err("day")}>
          <input value={day} onChange={(e) => setDay(e.target.value.replace(/\D/g, "").slice(0, 2))} inputMode="numeric" placeholder="Ex.: 10" className={inputClass} aria-invalid={!!err("day") || undefined} />
        </Field>
      </div>

      <label className="-mt-1 flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm select-none">
        <input type="checkbox" checked={variable} onChange={(e) => setVariable(e.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" />
        <span>
          O valor muda todo mês
          <span className="block text-[11px] text-muted-foreground">Luz, água, gás… O app usa a estimativa na previsão e pede o valor real quando você pagar.</span>
        </span>
      </label>

      <Field label="Pago com" error={err("payWith")}>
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

      {isCard && (
        <label className="-mt-1 flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm select-none">
          <input type="checkbox" checked={autoLaunch} onChange={(e) => setAutoLaunch(e.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" />
          <span>
            Lançar sozinho na fatura no dia do vencimento
            <span className="block text-[11px] text-muted-foreground">Ideal para assinaturas. Desmarcado, você confirma todo mês com &quot;Lançar&quot;.</span>
          </span>
        </label>
      )}

      <Field label="Termina em (opcional)" hint="Último mês em que esta conta vale. Deixe em branco se não tiver fim.">
        <input type="month" value={endMonth} onChange={(e) => setEndMonth(e.target.value)} className={inputClass} />
      </Field>

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" className="bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)]">
          {bill ? "Salvar alterações" : "Cadastrar"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function FixedBillFormDialog({ open, bill, onClose }: { open: boolean; bill?: FixedBill; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">{open && <FixedBillForm key={bill?.id ?? "new"} bill={bill} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}
