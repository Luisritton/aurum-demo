"use client";

import * as React from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { DebtForm, type DebtInitial } from "@/components/installments/debt-dialogs";
import { SplitEditor, computeShares, draftFromShares, emptyDraft, type SplitDraft } from "@/components/splits/split-editor";
import { useAppState } from "@/lib/app-state";
import { pickerCategories, type CategoryId } from "@/lib/categories";
import { storeName } from "@/lib/finance/reports";
import { activeAccounts, activeCards } from "@/lib/finance/calc";
import type { Transaction } from "@/lib/finance/types";
import { isInBillTx, isNoBalanceTx } from "@/lib/finance/store";
import { useFinance } from "@/lib/finance/use-finance";
import { formatBRL, parseBRL, toInputBRL } from "@/lib/format";
import { cn } from "@/lib/utils";
import { openRefund } from "@/components/refunds/refund-dialog";

/** Data local no formato do campo de data (aaaa-mm-dd), sem pular de dia por fuso horário. */
const toInputDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function Segmented<T extends string>({ value, onChange, options }: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; activeClass?: string }[];
}) {
  return (
    <div className="grid grid-flow-col gap-1 rounded-xl bg-muted p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn("rounded-lg py-1.5 text-sm font-medium text-muted-foreground transition-all", value === o.value && cn("bg-card text-foreground shadow-sm", o.activeClass))}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Formulário de lançamento: cria um novo ou edita um existente (tx). */
function TransactionForm({ tx, onDone, onDelete, onPerson }: { tx?: Transaction; onDone: () => void; onDelete?: () => void; onPerson?: (init: DebtInitial) => void }) {
  const f = useFinance()!;
  const cards = activeCards(f.data);
  const accounts = activeAccounts(f.data);

  const [kind, setKindState] = React.useState<"expense" | "income">(tx?.kind === "income" ? "income" : "expense");
  const setKind = (v: "expense" | "income" | "refund") => {
    if (v !== "refund") return setKindState(v);
    onDone();
    openRefund();
  };
  const [amount, setAmount] = React.useState(tx ? toInputBRL(tx.amount) : "");
  const [description, setDescription] = React.useState(tx?.description ?? "");
  // Categoria automática: ao digitar, usa a categoria da última vez com a mesma descrição (até você escolher outra).
  const [categoryTouched, setCategoryTouched] = React.useState(!!tx);
  const [autoCategory, setAutoCategory] = React.useState(false);
  const onDescription = (v: string) => {
    setDescription(v);
    if (categoryTouched) return;
    const key = storeName(v).toLocaleLowerCase("pt-BR");
    if (key.length < 3) return setAutoCategory(false);
    const last = f.data.transactions.find(
      (t) => t.kind === "expense" && t.categoryId !== "anterior" && storeName(t.description).toLocaleLowerCase("pt-BR") === key,
    );
    const visible = last && pickerCategories().some((c) => c.id === last.categoryId);
    if (visible) setCategory(last.categoryId);
    setAutoCategory(!!visible);
  };
  const [category, setCategory] = React.useState<CategoryId>(tx?.categoryId && tx.categoryId !== "anterior" ? tx.categoryId : "alimentacao");
  const [payment, setPayment] = React.useState(tx ? (tx.cardId ? `card:${tx.cardId}` : `account:${tx.accountId}`) : "");
  const [date, setDate] = React.useState(toInputDate(tx?.date ?? f.now));
  const [installments, setInstallments] = React.useState(tx?.installments ?? 1);
  const [tried, setTried] = React.useState(false);
  // "Já está no saldo" (conta) / "já está no valor usado" (cartão): começa como estava ao editar.
  const [inBalance, setInBalance] = React.useState(tx ? isNoBalanceTx(f.data, tx.id) || isInBillTx(f.data, tx.id) : false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  // Dividir com outras pessoas (só a sua parte conta como gasto).
  const oldSplit = tx ? f.data.splits.find((x) => x.transactionId === tx.id && x.payerId === null) : undefined;
  const [splitOn, setSplitOn] = React.useState(!!oldSplit);
  const [draft, setDraft] = React.useState<SplitDraft>(oldSplit ? draftFromShares(oldSplit.shares, oldSplit.total) : emptyDraft());

  // Entrada só cai em conta; gasto pode ser cartão ou conta.
  const options = [
    ...(kind === "expense" ? cards.map((c) => ({ id: `card:${c.id}`, label: `Cartão ${c.name}` })) : []),
    ...accounts.map((a) => ({ id: `account:${a.id}`, label: `Conta ${a.name}` })),
    // Compra no cartão de alguém: vira um parcelamento com essa pessoa.
    ...(kind === "expense" && onPerson && accounts.length ? [{ id: "person:", label: "Cartão de outra pessoa" }] : []),
  ];
  const pay = options.some((o) => o.id === payment) ? payment : options[0]?.id ?? "";
  const isCard = pay.startsWith("card:");
  const isPerson = pay === "person:";
  const n = parseBRL(amount);

  const errors = {
    amount: n === null || n <= 0 ? "Informe o valor" : undefined,
    description: !description.trim() ? "Escreva uma descrição" : undefined,
    payment: !pay ? "Cadastre uma conta ou cartão primeiro" : undefined,
  };
  const err = (k: keyof typeof errors) => (tried ? errors[k] : undefined);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    if (isPerson) return onPerson?.({ name: description.trim(), total: n!, categoryId: category });
    const dividing = splitOn && kind === "expense";
    const split = dividing ? computeShares(n!, draft) : null;
    if (split?.error) return setSaveError(split.error);
    if (split && !split.shares.some((x) => x.personId !== null)) return setSaveError("Escolha com quem dividir.");
    const [y, m, d] = date.split("-").map(Number);
    const sameDay = tx && toInputDate(tx.date) === date;
    const when = sameDay ? tx!.date : toInputDate(f.now) === date ? f.now : new Date(y, m - 1, d, 12);
    const [kindOf, id] = pay.split(":");
    const values: Omit<Transaction, "id"> = {
      date: when,
      description: description.trim(),
      amount: n!,
      kind,
      categoryId: kind === "income" ? "outros" : category,
      cardId: kindOf === "card" ? id : undefined,
      accountId: kindOf === "account" ? id : undefined,
      installments: kind === "expense" && kindOf === "card" && installments > 1 ? installments : undefined,
    };
    // "Já está no valor usado" só vale para compra à vista no cartão.
    const flag = inBalance && !(kindOf === "card" && values.installments);
    setSaveError(null);
    if (tx) {
      const r = f.actions.updateTransaction(tx.id, values, { inBalance: flag });
      if (r.error) return setSaveError(r.error);
      if (split) f.actions.setTxSplit(tx.id, { date: values.date, description: values.description, total: n!, payerId: null, shares: split.shares, groupId: oldSplit?.groupId, categoryId: values.categoryId });
      else if (oldSplit) f.actions.setTxSplit(tx.id, null);
      toast.success("Lançamento atualizado");
    } else {
      const r = f.actions.addTransaction(values, { inBalance: flag });
      if (r.error) return setSaveError(r.error);
      if (split && r.id) f.actions.setTxSplit(r.id, { date: values.date, description: values.description, total: n!, payerId: null, shares: split.shares, categoryId: values.categoryId });
      const where = options.find((o) => o.id === pay)?.label ?? "";
      toast.success(kind === "income" ? "Entrada registrada" : "Gasto registrado", {
        description: flag
          ? `${formatBRL(n!)} · ${where} · ${kindOf === "card" ? "já estava na fatura" : "já estava no saldo (o saldo não mudou)"}`
          : `${formatBRL(n!)} · ${where}${values.installments ? ` · ${values.installments}x` : ""}${split ? ` · sua parte ${formatBRL(split.shares.find((x) => x.personId === null)?.amount ?? 0)}` : ""}`,
      });
    }
    onDone();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{tx ? "Editar lançamento" : "Novo lançamento"}</DialogTitle>
        <DialogDescription>
          {tx?.installments ? "Compra parcelada: mudar aqui muda todas as parcelas." : "Registre um gasto ou uma entrada em segundos."}
        </DialogDescription>
      </DialogHeader>

      <Segmented
        value={kind}
        onChange={setKind}
        options={[
          { value: "expense", label: "Gasto", activeClass: "text-expense" },
          { value: "income", label: "Entrada", activeClass: "text-income" },
          ...(tx ? [] : [{ value: "refund" as const, label: "Reembolso", activeClass: "text-income" }]),
        ]}
      />

      <label className={cn("flex flex-col items-center gap-1 rounded-2xl border bg-muted/40 py-4", err("amount") && "border-expense/60")}>
        <span className="text-xs text-muted-foreground">{isCard && installments > 1 ? "Valor total da compra" : "Valor"}</span>
        <div className="flex items-baseline gap-1">
          <span className="text-lg text-muted-foreground">R$</span>
          <input
            autoFocus
            inputMode="decimal"
            placeholder="0,00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            aria-label="Valor"
            className="money w-40 bg-transparent text-center text-4xl font-semibold outline-none placeholder:text-muted-foreground/40"
          />
        </div>
        {isCard && installments > 1 && n ? <span className="text-xs text-muted-foreground">{installments}x de {formatBRL(n / installments)}</span> : null}
        {err("amount") && <span className="text-[11px] text-expense">{err("amount")}</span>}
      </label>

      <div>
        <Input
          value={description}
          onChange={(e) => onDescription(e.target.value)}
          placeholder={kind === "income" ? "Descrição (ex.: Pix recebido, Reembolso)" : "Descrição (ex.: Mercado, Uber)"}
          aria-label="Descrição"
          aria-invalid={!!err("description") || undefined}
          className="h-10"
        />
        {err("description") && <span className="text-[11px] text-expense">{err("description")}</span>}
      </div>

      {kind === "expense" && (
        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            Categoria{autoCategory && !categoryTouched && <span className="font-normal text-primary"> · escolhida pela última vez que você lançou isso</span>}
          </span>
          <div className="grid grid-cols-4 gap-2">
            {pickerCategories(category).map(({ id, label, icon: Icon, color }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setCategory(id);
                  setCategoryTouched(true);
                }}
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
      )}

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">{kind === "expense" ? "Pago com" : "Recebido em"}</span>
          <select value={pay} onChange={(e) => setPayment(e.target.value)} className="h-10 rounded-lg border border-input bg-transparent px-2.5 text-sm dark:bg-input/30">
            {options.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          {err("payment") && <span className="text-[11px] text-expense">{err("payment")}</span>}
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Data</span>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-10" />
        </label>
      </div>

      {isPerson && (
        <p className="rounded-xl border border-primary/30 bg-primary/5 px-3 py-2.5 text-xs text-muted-foreground">
          Vira um <span className="font-medium text-foreground">parcelamento com outra pessoa</span>: no próximo passo você diz com quem, em quantas parcelas e
          em que dia paga. Não usa o limite dos seus cartões.
        </p>
      )}

      {kind === "expense" && isCard && (
        <label className="flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5">
          <span className="text-sm">
            Parcelado em
            <span className="block text-xs text-muted-foreground">Cada parcela cai numa fatura</span>
          </span>
          <select value={installments} onChange={(e) => setInstallments(Number(e.target.value))} className="h-9 rounded-lg border border-input bg-transparent px-2 text-sm dark:bg-input/30">
            {Array.from({ length: 24 }, (_, i) => i + 1).map((k) => (
              <option key={k} value={k}>
                {k === 1 ? "À vista" : `${k}x`}
              </option>
            ))}
          </select>
        </label>
      )}

      {kind === "expense" && pay && !isPerson && (
        <div className={cn("flex flex-col gap-3 rounded-xl border p-3", splitOn && "border-primary/40")}>
          <label className="flex cursor-pointer items-start gap-3 text-sm select-none">
            <input type="checkbox" checked={splitOn} onChange={(e) => setSplitOn(e.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" />
            <span>
              Dividir com…
              <span className="block text-[11px] text-muted-foreground">Só a sua parte conta como gasto; o resto fica &quot;a receber&quot; em Dividir gastos.</span>
            </span>
          </label>
          {splitOn && (
            <SplitEditor
              total={n ?? 0}
              draft={draft}
              onChange={setDraft}
              hint={isCard && installments > 1 ? "Alguém usou o seu cartão? Tire você da divisão: a pessoa te paga parcela por parcela." : "Tire você da divisão se a compra é toda de outra pessoa."}
            />
          )}
        </div>
      )}

      {pay && !isPerson && !(isCard && installments > 1) && (
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm select-none">
          <input type="checkbox" checked={inBalance} onChange={(e) => setInBalance(e.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" />
          <span>
            {isCard ? "Já está no valor usado do cartão" : "Já está no saldo da conta (só para registrar)"}
            <span className="block text-[11px] text-muted-foreground">
              {isCard
                ? "Marque se você já contou esta compra ao ajustar o valor usado. A fatura não muda; a compra só ganha categoria."
                : kind === "income"
                  ? "Marque se o saldo que você informou já inclui esta entrada. O saldo não muda."
                  : "Marque se o saldo que você informou já tinha este gasto descontado. O saldo não muda."}
            </span>
          </span>
        </label>
      )}
      {isCard && installments > 1 && (
        <p className="-mt-2 text-[11px] text-muted-foreground">Compra parcelada antiga? Use &quot;Ajustar valor usado → parcelas de compras antigas&quot; no cartão.</p>
      )}
      {!isCard && !isPerson && kind === "expense" && pay && !inBalance && <p className="-mt-2 text-[11px] text-muted-foreground">Sai do saldo da conta na hora.</p>}
      {saveError && <p className="rounded-xl bg-expense/10 px-3 py-2 text-sm text-expense">{saveError}</p>}

      <DialogFooter className={cn(tx && "sm:justify-between")}>
        {tx && onDelete && (
          <Button type="button" variant="ghost" className="gap-1.5 text-expense hover:text-expense" onClick={onDelete}>
            <Trash2 className="size-4" /> Apagar
          </Button>
        )}
        <div className="flex gap-2">
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancelar
          </Button>
          <Button type="submit" className="bg-gold-gradient px-5 font-semibold text-[oklch(0.22_0.03_70)]">
            {tx ? "Salvar alterações" : isPerson ? "Continuar" : "Salvar"}
          </Button>
        </div>
      </DialogFooter>
    </form>
  );
}

/** Janela de lançamento (nova ou edição). */
export function TransactionDialog({ open, onOpenChange, tx, onDelete }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  tx?: Transaction;
  onDelete?: () => void;
}) {
  const ready = !!useFinance();
  const [debt, setDebt] = React.useState<DebtInitial | null>(null);
  const change = (o: boolean) => {
    if (!o) setDebt(null);
    onOpenChange(o);
  };
  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        {open && ready && debt && <DebtForm initial={debt} onDone={() => change(false)} title="Comprei no cartão de outra pessoa" />}
        {open && ready && !debt && <TransactionForm key={tx?.id ?? "new"} tx={tx} onDone={() => change(false)} onDelete={onDelete} onPerson={tx ? undefined : setDebt} />}
      </DialogContent>
    </Dialog>
  );
}

/** Lançamento rápido (botão "+" ou tecla N). */
export function QuickAdd() {
  const { quickAddOpen, setQuickAddOpen } = useAppState();
  return <TransactionDialog open={quickAddOpen} onOpenChange={setQuickAddOpen} />;
}
