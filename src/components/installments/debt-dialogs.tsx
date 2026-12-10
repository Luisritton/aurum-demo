"use client";

import * as React from "react";
import { toast } from "sonner";

import { Field, MoneyField, inputClass } from "@/components/cards/form-bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { pickerCategories, type CategoryId } from "@/lib/categories";
import { activeAccounts } from "@/lib/finance/calc";
import { debtPlans } from "@/lib/finance/installments";
import type { FixedBill } from "@/lib/finance/types";
import { useFinance } from "@/lib/finance/use-finance";
import { formatBRL, formatMonth, parseBRL, toInputBRL } from "@/lib/format";
import { cn } from "@/lib/utils";

const toInputDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const toInputMonth = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
const round2 = (n: number) => Math.round(n * 100) / 100;

export type DebtInitial = { name?: string; total?: number; categoryId?: CategoryId };

/** Quantas parcelas foram marcadas como pagas antes do cadastro (sem lançamento no app). */
export const paidBeforeOf = (paidBills: string[], billId: string) => paidBills.filter((k) => k.startsWith(`bill:${billId}:`) && k.split(":").length === 3).length;

/** Cadastro/edição de um parcelamento com outra pessoa. */
export function DebtForm({ bill, initial, onDone, title }: { bill?: FixedBill; initial?: DebtInitial; onDone: () => void; title?: string }) {
  const f = useFinance()!;
  const accounts = activeAccounts(f.data);
  const n0 = bill?.installments ?? 10;
  const [name, setName] = React.useState(bill?.name ?? initial?.name ?? "");
  const [person, setPerson] = React.useState(bill?.person ?? "");
  const [total, setTotal] = React.useState(bill ? toInputBRL(bill.amount * n0) : initial?.total ? toInputBRL(initial.total) : "");
  const [count, setCount] = React.useState(n0);
  // Valor da parcela: calculado do total, mas dá para trocar (juros).
  const [parcelEdit, setParcelEdit] = React.useState<string | null>(bill ? toInputBRL(bill.amount) : null);
  const [day, setDay] = React.useState(bill?.dueDay ?? 10);
  const [accountId, setAccountId] = React.useState(bill?.accountId || accounts[0]?.id || "");
  const [category, setCategory] = React.useState<CategoryId>((bill?.categoryId as CategoryId) ?? initial?.categoryId ?? "compras");
  const [start, setStart] = React.useState(toInputMonth(bill?.startDate ?? new Date(f.now.getFullYear(), f.now.getMonth(), 1)));
  const [paidBefore, setPaidBefore] = React.useState(bill ? paidBeforeOf(f.data.paidBills, bill.id) : 0);
  const [tried, setTried] = React.useState(false);

  const totalN = parseBRL(total);
  const autoParcel = totalN && count ? round2(totalN / count) : null;
  const parcel = parcelEdit !== null ? parseBRL(parcelEdit) : autoParcel;
  const interest = parcel && totalN ? round2(parcel * count - totalN) : 0;
  const startDate = (() => {
    const [yy, mm] = start.split("-").map(Number);
    return yy && mm ? new Date(yy, mm - 1, 1) : null;
  })();
  const endDate = startDate ? new Date(startDate.getFullYear(), startDate.getMonth() + count - 1, 1) : null;

  // Parcelas já pagas pelo app (com lançamento) não podem ser desmarcadas por aqui.
  const paidInApp = bill ? f.data.paidBills.filter((k) => k.startsWith(`bill:${bill.id}:`) && k.split(":").length > 3).length : 0;

  const errors = {
    name: !name.trim() ? "Diga o que você comprou" : undefined,
    person: !person.trim() ? "Com quem é o parcelamento?" : undefined,
    total: !totalN || totalN <= 0 ? "Informe o valor total" : undefined,
    parcel: !parcel || parcel <= 0 ? "Informe o valor da parcela" : undefined,
    account: !accountId ? "Cadastre uma conta primeiro" : undefined,
    start: !startDate ? "Escolha o mês da 1ª parcela" : undefined,
  };
  const err = (k: keyof typeof errors) => (tried ? errors[k] : undefined);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    const values: Omit<FixedBill, "id" | "createdAt"> = {
      name: name.trim(),
      person: person.trim(),
      amount: round2(parcel!),
      installments: count,
      startDate: startDate!,
      endDate: endDate!,
      dueDay: day,
      accountId,
      categoryId: category,
    };
    const before = Math.min(paidBefore, count);
    if (bill) {
      f.actions.updateDebt(bill.id, values, before);
      toast.success("Parcelamento atualizado");
    } else {
      f.actions.addDebt(values, before);
      toast.success("Parcelamento cadastrado", { description: `${count}x de ${formatBRL(parcel!)} · ${person.trim()}` });
    }
    onDone();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{title ?? (bill ? "Editar parcelamento" : "Parcelamento com outra pessoa")}</DialogTitle>
        <DialogDescription>Compra feita no cartão de alguém, que você paga a essa pessoa todo mês. Não usa o limite dos seus cartões.</DialogDescription>
      </DialogHeader>

      <div className="grid grid-cols-2 gap-3">
        <Field label="O que você comprou" error={err("name")}>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Videogame" className={inputClass} aria-invalid={!!err("name") || undefined} autoFocus={!initial?.name} />
        </Field>
        <Field label="Com quem" error={err("person")}>
          <input value={person} onChange={(e) => setPerson(e.target.value)} placeholder="Ex.: Otávio" className={inputClass} aria-invalid={!!err("person") || undefined} autoFocus={!!initial?.name} />
        </Field>
      </div>

      <div className="grid grid-cols-[1fr_auto] gap-3">
        <Field label="Valor total da compra" error={err("total")}>
          <MoneyField value={total} onChange={setTotal} invalid={!!err("total")} ariaLabel="Valor total" />
        </Field>
        <Field label="Parcelas">
          <select value={count} onChange={(e) => setCount(Number(e.target.value))} className={cn(inputClass, "w-24")}>
            {Array.from({ length: 48 }, (_, i) => i + 1).map((k) => (
              <option key={k} value={k}>
                {k}x
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field
        label="Valor de cada parcela"
        error={err("parcel")}
        hint={
          parcelEdit === null
            ? "Calculado pelo total. Se a pessoa cobrou juros, troque aqui."
            : interest > 0
              ? `Total a pagar: ${formatBRL(parcel! * count)} (${formatBRL(interest)} a mais que a compra)`
              : `Total a pagar: ${formatBRL((parcel ?? 0) * count)}`
        }
      >
        <div className="flex gap-2">
          <div className="flex-1">
            <MoneyField value={parcelEdit ?? (autoParcel ? toInputBRL(autoParcel) : "")} onChange={setParcelEdit} invalid={!!err("parcel")} ariaLabel="Valor da parcela" />
          </div>
          {parcelEdit !== null && (
            <Button type="button" variant="ghost" size="sm" className="h-10" onClick={() => setParcelEdit(null)}>
              Recalcular
            </Button>
          )}
        </div>
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Dia em que você paga">
          <select value={day} onChange={(e) => setDay(Number(e.target.value))} className={inputClass}>
            {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
              <option key={d} value={d}>
                Dia {d}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Sai da conta" error={err("account")}>
          <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className={inputClass}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Mês da 1ª parcela" error={err("start")} hint={endDate ? `Última: ${formatMonth(endDate).toLowerCase()}` : undefined}>
          <input type="month" value={start} onChange={(e) => setStart(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Categoria">
          <select value={category} onChange={(e) => setCategory(e.target.value as CategoryId)} className={inputClass}>
            {pickerCategories(category).map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field
        label="Já paguei (antes de cadastrar)"
        hint={
          paidInApp
            ? `${paidInApp} ${paidInApp === 1 ? "parcela foi paga" : "parcelas foram pagas"} pelo app e continuam marcadas.`
            : "Essas parcelas contam como pagas e não mexem no saldo, porque o banco já descontou."
        }
      >
        <select value={paidBefore} onChange={(e) => setPaidBefore(Number(e.target.value))} className={inputClass}>
          {Array.from({ length: count }, (_, i) => i).map((k) => (
            <option key={k} value={k}>
              {k === 0 ? "Nenhuma parcela" : `${k} ${k === 1 ? "parcela" : "parcelas"}`}
            </option>
          ))}
        </select>
      </Field>

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" className="bg-gold-gradient px-5 font-semibold text-[oklch(0.22_0.03_70)]">
          {bill ? "Salvar alterações" : "Cadastrar"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function DebtFormDialog({ open, bill, initial, onClose }: { open: boolean; bill?: FixedBill; initial?: DebtInitial; onClose: () => void }) {
  const ready = !!useFinance();
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">{open && ready && <DebtForm key={bill?.id ?? "new"} bill={bill} initial={initial} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

/** Pagar uma ou mais parcelas (adiantar) de um parcelamento com pessoa. */
export function DebtPayForm({ bill, onDone }: { bill: FixedBill; onDone: () => void }) {
  const f = useFinance()!;
  const accounts = activeAccounts(f.data);
  const plan = debtPlans(f.data, f.now).find((p) => p.id === bill.id);
  const open = plan?.parcels.filter((p) => !p.paidKey) ?? [];
  const [count, setCount] = React.useState(1);
  const [amount, setAmount] = React.useState<string | null>(null);
  const [accountId, setAccountId] = React.useState(bill.accountId || accounts[0]?.id || "");
  const first = open[0];
  const [date, setDate] = React.useState(toInputDate(first && first.due < f.now ? first.due : f.now));
  const [inBalance, setInBalance] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  if (!plan || !first) return <p className="p-2 text-sm text-muted-foreground">Este parcelamento já está quitado.</p>;
  const chosen = open.slice(0, count);
  const value = amount !== null ? parseBRL(amount) : round2(bill.amount * count);
  const which = count === 1 ? `parcela ${chosen[0].n}/${plan.total}` : `parcelas ${chosen[0].n} a ${chosen[count - 1].n} de ${plan.total}`;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!value || value <= 0) return setError("Informe o valor pago.");
    if (!accountId) return setError("Escolha a conta.");
    const [yy, mm, dd] = date.split("-").map(Number);
    const r = f.actions.payDebt({ billId: bill.id, months: chosen.map((p) => p.month), amount: value, date: new Date(yy, mm - 1, dd, 12), accountId, inBalance });
    if (r.error) return setError(r.error);
    const done = plan.paidCount + count >= plan.total;
    toast.success(done ? `${bill.name} quitado ✓` : `Paguei: ${which}`, {
      description: inBalance ? `${formatBRL(value)} · já estava no saldo (o saldo não mudou)` : `${formatBRL(value)} para ${bill.person}.`,
    });
    onDone();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>
          Pagar {bill.name} · {bill.person}
        </DialogTitle>
        <DialogDescription>
          {first.due < f.now ? "Atrasada: " : "Vence "}dia {first.due.getDate()}/{String(first.due.getMonth() + 1).padStart(2, "0")} · {which}
        </DialogDescription>
      </DialogHeader>
      {open.length > 1 && (
        <Field label="Quantas parcelas" hint={count > 1 ? "Adiantar: as próximas parcelas também ficam pagas." : undefined}>
          <select
            value={count}
            onChange={(e) => {
              setCount(Number(e.target.value));
              setAmount(null);
            }}
            className={inputClass}
          >
            {open.map((p, i) => (
              <option key={p.n} value={i + 1}>
                {i === 0 ? `Só esta (${p.n}/${plan.total})` : `${i + 1} parcelas (até a ${p.n}/${plan.total})`}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field label="Valor pago" hint={amount !== null ? `Previsto: ${formatBRL(bill.amount * count)}` : undefined}>
        <MoneyField value={amount ?? toInputBRL(round2(bill.amount * count))} onChange={setAmount} ariaLabel="Valor pago" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Saiu da conta">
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
          Já está no saldo da conta (só para registrar)
          <span className="block text-[11px] text-muted-foreground">Marque se você pagou antes de informar o saldo no app. O saldo não muda.</span>
        </span>
      </label>
      {error && <p className="rounded-xl bg-expense/10 px-3 py-2 text-sm text-expense">{error}</p>}
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" className="bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)]">
          Paguei
        </Button>
      </DialogFooter>
    </form>
  );
}
