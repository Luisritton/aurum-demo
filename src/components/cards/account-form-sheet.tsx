"use client";

import * as React from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-media-query";
import { bankPreset } from "@/lib/finance/banks";
import type { Account, AccountType, BankId } from "@/lib/finance/types";
import { useFinance } from "@/lib/finance/use-finance";
import { parseBRL, toInputBRL } from "@/lib/format";
import { AccountTile } from "./account-tile";
import { BankPicker, Field, MoneyField, inputClass } from "./form-bits";

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  corrente: "Conta corrente",
  poupanca: "Poupança",
  digital: "Carteira digital",
};

function AccountForm({ account, onDone }: { account?: Account; onDone: () => void }) {
  const f = useFinance()!;
  const [bank, setBank] = React.useState<BankId>(account?.bank ?? "nubank");
  const [color, setColor] = React.useState(account?.color ?? "#8a7350");
  const [name, setName] = React.useState(account?.name ?? "Nubank");
  const [type, setType] = React.useState<AccountType>(account?.type ?? "corrente");
  const [balance, setBalance] = React.useState(account ? toInputBRL(account.balance) : "");
  const [tried, setTried] = React.useState(false);

  const balanceN = parseBRL(balance);
  const errors = {
    name: !name.trim() ? "Dê um nome à conta" : undefined,
    balance: balanceN === null ? "Informe o saldo atual (pode ser 0)" : undefined,
  };

  const pickBank = (b: BankId) => {
    if (!name.trim() || name === bankPreset(bank).name) setName(b === "outro" ? "" : bankPreset(b).name);
    setBank(b);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errors.name || errors.balance) return;
    const values = { name: name.trim(), bank, type, color: bank === "outro" ? color : undefined };
    if (account) {
      f.actions.updateAccount(account.id, values);
      if (balanceN !== account.balance) f.actions.adjustBalance(account.id, balanceN!);
      toast.success("Conta atualizada");
    } else {
      f.actions.addAccount({ ...values, balance: balanceN! });
      toast.success("Conta cadastrada");
    }
    onDone();
  };

  const err = (k: keyof typeof errors) => (tried ? errors[k] : undefined);

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-4 pb-4">
        <div className="mx-auto w-full max-w-[12rem]">
          <AccountTile account={{ id: "preview", name: name || "Minha conta", bank, type, color, balance: balanceN ?? 0 }} />
        </div>

        <Field label="Banco">
          <BankPicker value={bank} color={color} onChange={pickBank} onColorChange={setColor} />
        </Field>

        <Field label="Nome da conta" error={err("name")}>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Nubank" aria-invalid={!!err("name") || undefined} className={inputClass} />
        </Field>

        <Field label="Tipo">
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
            {(Object.keys(ACCOUNT_TYPE_LABEL) as AccountType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                className={`rounded-lg py-1.5 text-xs font-medium transition-all ${type === t ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}
              >
                {ACCOUNT_TYPE_LABEL[t].replace("Conta ", "")}
              </button>
            ))}
          </div>
        </Field>

        <Field label={account ? "Saldo atual" : "Saldo atual (o que aparece no app do banco)"} error={err("balance")} hint={account ? "Se mudar, fica registrado como ajuste de saldo." : undefined}>
          <MoneyField value={balance} onChange={setBalance} invalid={!!err("balance")} ariaLabel="Saldo atual" />
        </Field>
      </div>

      <SheetFooter className="border-t">
        <div className="flex gap-2">
          <Button type="button" variant="ghost" className="flex-1" onClick={onDone}>
            Cancelar
          </Button>
          <Button type="submit" className="flex-1 bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)]">
            {account ? "Salvar alterações" : "Cadastrar conta"}
          </Button>
        </div>
      </SheetFooter>
    </form>
  );
}

export function AccountFormSheet({ open, onOpenChange, account }: { open: boolean; onOpenChange: (o: boolean) => void; account?: Account }) {
  const isMobile = useIsMobile();
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side={isMobile ? "bottom" : "right"} className="flex max-h-[92dvh] flex-col gap-0 sm:max-h-none sm:max-w-md max-sm:rounded-t-3xl">
        <SheetHeader>
          <SheetTitle>{account ? "Editar conta" : "Nova conta"}</SheetTitle>
          <SheetDescription>Contas guardam o seu dinheiro: corrente, poupança ou carteira digital.</SheetDescription>
        </SheetHeader>
        {open && <AccountForm key={account?.id ?? "new"} account={account} onDone={() => onOpenChange(false)} />}
      </SheetContent>
    </Sheet>
  );
}
