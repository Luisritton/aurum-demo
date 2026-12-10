"use client";

import * as React from "react";
import { toast } from "sonner";

import { CreditCardArt } from "@/components/home/credit-card-art";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-media-query";
import { activeAccounts } from "@/lib/finance/calc";
import { bankPreset } from "@/lib/finance/banks";
import type { BankId, CardBrand, CreditCard } from "@/lib/finance/types";
import { useFinance } from "@/lib/finance/use-finance";
import { parseBRL, toInputBRL } from "@/lib/format";
import { AdjustUsedDialog } from "./adjust-used-dialog";
import { BankPicker, Field, MoneyField, inputClass } from "./form-bits";

const BRANDS: CardBrand[] = ["Visa", "Mastercard", "Elo", "American Express", "Hipercard"];

function CardForm({ card, onDone }: { card?: CreditCard; onDone: (created?: CreditCard) => void }) {
  const f = useFinance()!;
  const accounts = activeAccounts(f.data);
  const [bank, setBank] = React.useState<BankId>(card?.bank ?? "nubank");
  const [color, setColor] = React.useState(card?.color ?? "#8a7350");
  const [name, setName] = React.useState(card?.name ?? bankPreset("nubank").name);
  const [brand, setBrand] = React.useState<CardBrand>(card?.brand ?? "Mastercard");
  const [tier, setTier] = React.useState(card?.tier ?? "");
  const [last4, setLast4] = React.useState(card?.last4 ?? "");
  const [limit, setLimit] = React.useState(card ? toInputBRL(card.limit) : "");
  const [closingDay, setClosingDay] = React.useState(String(card?.closingDay ?? ""));
  const [dueDay, setDueDay] = React.useState(String(card?.dueDay ?? ""));
  const [payer, setPayer] = React.useState(card?.payerAccountId ?? accounts.find((a) => a.bank === bank)?.id ?? accounts[0]?.id ?? "");
  const [tried, setTried] = React.useState(false);
  const [hasUsage, setHasUsage] = React.useState(true);

  const day = (v: string) => {
    const n = Number(v);
    return Number.isInteger(n) && n >= 1 && n <= 31 ? n : null;
  };
  const limitN = parseBRL(limit);
  const errors = {
    name: !name.trim() ? "Dê um nome ao cartão" : undefined,
    limit: limitN === null || limitN <= 0 ? "Informe o limite" : undefined,
    closingDay: day(closingDay) === null ? "Dia de 1 a 31" : undefined,
    dueDay: day(dueDay) === null ? "Dia de 1 a 31" : undefined,
    last4: last4 && !/^\d{4}$/.test(last4) ? "Use exatamente 4 números" : undefined,
    payer: !payer ? "Escolha a conta" : undefined,
  };
  const hasError = Object.values(errors).some(Boolean);

  const pickBank = (b: BankId) => {
    setBank(b);
    if (!name.trim() || name === bankPreset(bank).name) setName(b === "outro" ? "" : bankPreset(b).name);
    const same = accounts.find((a) => a.bank === b);
    if (same && !card) setPayer(same.id);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (hasError) return;
    const values = {
      name: name.trim(),
      bank,
      color: bank === "outro" ? color : undefined,
      brand,
      tier: tier.trim() || undefined,
      last4: last4 || undefined,
      limit: limitN!,
      closingDay: day(closingDay)!,
      dueDay: day(dueDay)!,
      payerAccountId: payer,
    };
    if (card) {
      f.actions.updateCard(card.id, values);
      toast.success("Cartão atualizado");
      onDone();
    } else {
      const id = f.actions.addCard(values);
      toast.success("Cartão cadastrado", { description: "Ele já aparece aqui e na tela inicial." });
      onDone(hasUsage ? { ...values, id } : undefined);
    }
  };

  const err = (k: keyof typeof errors) => (tried ? errors[k] : undefined);

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-4 pb-4">
        {/* Prévia ao vivo */}
        <div className="mx-auto w-full max-w-[17rem]">
          <CreditCardArt card={{ bank, color, name: name || "Meu cartão", brand, tier: tier || undefined, last4: /^\d{4}$/.test(last4) ? last4 : undefined }} />
        </div>

        <Field label="Banco">
          <BankPicker value={bank} color={color} onChange={pickBank} onColorChange={setColor} />
        </Field>

        <Field label="Nome do cartão" error={err("name")}>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Nubank Ultravioleta" aria-invalid={!!err("name") || undefined} className={inputClass} />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Bandeira">
            <select value={brand} onChange={(e) => setBrand(e.target.value as CardBrand)} className={inputClass}>
              {BRANDS.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </select>
          </Field>
          <Field label="Categoria (opcional)" hint="Ex.: Platinum, Gold">
            <input value={tier} onChange={(e) => setTier(e.target.value)} className={inputClass} />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Limite total" error={err("limit")}>
            <MoneyField value={limit} onChange={setLimit} invalid={!!err("limit")} ariaLabel="Limite total" />
          </Field>
          <Field label="4 últimos dígitos" hint="Opcional" error={err("last4")}>
            <input
              value={last4}
              onChange={(e) => setLast4(e.target.value.replace(/\D/g, "").slice(0, 4))}
              inputMode="numeric"
              placeholder="0000"
              aria-invalid={!!err("last4") || undefined}
              className={inputClass}
            />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Dia do fechamento" error={err("closingDay")}>
            <input value={closingDay} onChange={(e) => setClosingDay(e.target.value.replace(/\D/g, "").slice(0, 2))} inputMode="numeric" placeholder="Ex.: 21" aria-invalid={!!err("closingDay") || undefined} className={inputClass} />
          </Field>
          <Field label="Dia do vencimento" error={err("dueDay")}>
            <input value={dueDay} onChange={(e) => setDueDay(e.target.value.replace(/\D/g, "").slice(0, 2))} inputMode="numeric" placeholder="Ex.: 3" aria-invalid={!!err("dueDay") || undefined} className={inputClass} />
          </Field>
        </div>
        {day(closingDay) && (
          <p className="-mt-2 text-[11px] text-muted-foreground">Melhor dia de compra: dia {(day(closingDay)! % 31) + 1}.</p>
        )}

        <Field label="Conta que paga a fatura" error={err("payer")}>
          <select value={payer} onChange={(e) => setPayer(e.target.value)} className={inputClass}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Field>

        {!card && (
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm select-none">
            <input type="checkbox" checked={hasUsage} onChange={(e) => setHasUsage(e.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" />
            <span>
              Este cartão já tem gastos
              <span className="block text-[11px] text-muted-foreground">Depois de salvar, você informa a fatura atual e as parcelas de compras antigas.</span>
            </span>
          </label>
        )}

        <p className="rounded-xl bg-muted/60 p-3 text-[11px] text-muted-foreground">
          Por segurança, o app nunca pede o número completo do cartão nem o código de segurança.
        </p>
      </div>

      <SheetFooter className="border-t">
        <div className="flex gap-2">
          <Button type="button" variant="ghost" className="flex-1" onClick={() => onDone()}>
            Cancelar
          </Button>
          <Button type="submit" className="flex-1 bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)]">
            {card ? "Salvar alterações" : "Cadastrar cartão"}
          </Button>
        </div>
      </SheetFooter>
    </form>
  );
}

export function CardFormSheet({ open, onOpenChange, card }: { open: boolean; onOpenChange: (o: boolean) => void; card?: CreditCard }) {
  const isMobile = useIsMobile();
  // Cartão recém-cadastrado que "já tem gastos": abre a janela do valor usado em seguida.
  const [openingFor, setOpeningFor] = React.useState<CreditCard | null>(null);
  return (
    <>
      <AdjustUsedDialog card={openingFor} isNew onClose={() => setOpeningFor(null)} />
      <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side={isMobile ? "bottom" : "right"} className="flex max-h-[92dvh] flex-col gap-0 sm:max-h-none sm:max-w-md max-sm:rounded-t-3xl">
        <SheetHeader>
          <SheetTitle>{card ? "Editar cartão" : "Novo cartão"}</SheetTitle>
          <SheetDescription>{card ? "Mude o que precisar. A prévia atualiza na hora." : "Preencha os dados. A prévia mostra como o cartão vai ficar."}</SheetDescription>
        </SheetHeader>
        {open && (
          <CardForm
            key={card?.id ?? "new"}
            card={card}
            onDone={(created) => {
              onOpenChange(false);
              if (created) setOpeningFor(created);
            }}
          />
        )}
      </SheetContent>
      </Sheet>
    </>
  );
}
