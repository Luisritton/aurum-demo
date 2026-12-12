"use client";

import * as React from "react";
import { Search, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";

import { Field, MoneyField, inputClass } from "@/components/cards/form-bits";
import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { categoryById, pickerCategories, type CategoryId } from "@/lib/categories";
import { activeAccounts, activeCards, chargedInstallments, closingForDue, firstDueDate, refundedAmount } from "@/lib/finance/calc";
import { splitEqually } from "@/lib/finance/splits";
import { isNoBalanceTx } from "@/lib/finance/store";
import type { FinanceData, Transaction } from "@/lib/finance/types";
import { useFinance } from "@/lib/finance/use-finance";
import { formatBRL, parseBRL, toInputBRL } from "@/lib/format";
import { cn } from "@/lib/utils";

/* ---------- Abrir de qualquer tela ---------- */

export type RefundTarget = {
  /** "card:<id>" ou "account:<id>": onde o reembolso caiu. */
  source?: string;
  /** Compra que está sendo reembolsada. */
  txId?: string;
  /** Aberto a partir de uma fatura: o reembolso entra nela (data até o fechamento). */
  billDue?: number;
  /** Editar um reembolso já lançado. */
  edit?: Transaction;
};

const OPEN_EVENT = "aurum:refund-open";
export const openRefund = (target: RefundTarget = {}) => window.dispatchEvent(new CustomEvent<RefundTarget>(OPEN_EVENT, { detail: target }));

export function RefundHost() {
  const [target, setTarget] = React.useState<RefundTarget | null>(null);
  const [n, setN] = React.useState(0);
  const ready = !!useFinance();
  React.useEffect(() => {
    const on = (e: Event) => {
      setTarget((e as CustomEvent<RefundTarget>).detail ?? {});
      setN((k) => k + 1);
    };
    window.addEventListener(OPEN_EVENT, on);
    return () => window.removeEventListener(OPEN_EVENT, on);
  }, []);
  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && setTarget(null)}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        {target && ready && <RefundForm key={n} target={target} onDone={() => setTarget(null)} />}
      </DialogContent>
    </Dialog>
  );
}

/* ---------- Formulário ---------- */

const toInputDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const shortDate = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" });
const sourceOf = (t: Transaction) => (t.cardId ? `card:${t.cardId}` : `account:${t.accountId}`);

/** Parcelas que ainda dá para cancelar numa compra parcelada (as que caem a partir da fatura aberta na data do reembolso). */
function cancellable(data: FinanceData, tx: Transaction, date: Date, editId?: string) {
  const card = tx.cardId ? data.cards.find((c) => c.id === tx.cardId) : undefined;
  const total = tx.installments ?? 1;
  if (!card || total < 2) return null;
  // Sem o próprio reembolso que está sendo editado.
  const others = editId ? { ...data, transactions: data.transactions.filter((t) => t.id !== editId) } : data;
  const upTo = chargedInstallments(others, tx);
  const first = firstDueDate(card, tx.date);
  const open = firstDueDate(card, date).getTime();
  let from = 0;
  for (let k = 0; k < upTo; k++) {
    if (new Date(first.getFullYear(), first.getMonth() + k, 1).getTime() >= new Date(new Date(open).getFullYear(), new Date(open).getMonth(), 1).getTime()) {
      from = k + 1;
      break;
    }
  }
  if (!from) return null;
  const count = upTo - from + 1;
  const amount = splitEqually(tx.amount, total).slice(from - 1, upTo).reduce((s, p) => s + p, 0);
  return { from, count, amount: Math.round(amount * 100) / 100 };
}

function RefundForm({ target, onDone }: { target: RefundTarget; onDone: () => void }) {
  const f = useFinance()!;
  const { data, now, actions } = f;
  const edit = target.edit;
  const original = (id?: string) => (id ? data.transactions.find((t) => t.id === id && t.kind === "expense") : undefined);
  const startTx = original(edit?.refundOf ?? target.txId);

  const sources = [
    ...activeCards(data).map((c) => ({ id: `card:${c.id}`, label: `Cartão ${c.name}` })),
    ...activeAccounts(data).map((a) => ({ id: `account:${a.id}`, label: `Conta ${a.name}` })),
  ];
  const [source, setSource] = React.useState(edit ? sourceOf(edit) : startTx ? sourceOf(startTx) : (target.source ?? sources[0]?.id ?? ""));
  const [mode, setMode] = React.useState<"app" | "fora">(edit ? (edit.refundOf ? "app" : "fora") : "app");
  const [pickedId, setPickedId] = React.useState<string | undefined>(startTx?.id);
  const [query, setQuery] = React.useState("");
  const [amount, setAmount] = React.useState(() => {
    if (edit) return toInputBRL(edit.amount);
    if (startTx) return toInputBRL(Math.max(0, startTx.amount - refundedAmount(data, startTx.id)));
    return "";
  });
  const [description, setDescription] = React.useState(edit && !edit.refundOf ? edit.description : "");
  const [useCategory, setUseCategory] = React.useState(!!edit && !edit.refundOf && edit.categoryId !== "anterior");
  const [category, setCategory] = React.useState<CategoryId>(edit && edit.categoryId !== "anterior" ? edit.categoryId : "compras");
  const [date, setDate] = React.useState(() => {
    if (edit) return toInputDate(edit.date);
    // Aberto de uma fatura já fechada: o reembolso entra nela (no dia do fechamento).
    const card = target.source?.startsWith("card:") ? data.cards.find((c) => `card:${c.id}` === target.source) : undefined;
    if (card && target.billDue) {
      const closing = closingForDue(card, new Date(target.billDue));
      if (closing < now) return toInputDate(closing);
    }
    return toInputDate(now);
  });
  const [cancelMode, setCancelMode] = React.useState(!!edit?.cancelFrom);
  const [inBalance, setInBalance] = React.useState(edit ? isNoBalanceTx(data, edit.id) : false);
  const [tried, setTried] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);

  const [kindOf, sourceId] = source.split(":");
  const isCard = kindOf === "card";
  const card = isCard ? data.cards.find((c) => c.id === sourceId) : undefined;
  const [yy, mm, dd] = date.split("-").map(Number);
  const when = edit && toInputDate(edit.date) === date ? edit.date : toInputDate(now) === date ? now : new Date(yy, mm - 1, dd, 12);

  // Compras do cartão/conta escolhido que ainda podem ser reembolsadas.
  const leftOf = (t: Transaction) => Math.max(0, Math.round((t.amount - refundedAmount(data, t.id, edit?.id)) * 100) / 100);
  const q = query.trim().toLocaleLowerCase("pt-BR");
  const candidates = data.transactions
    .filter((t) => t.kind === "expense" && t.categoryId !== "anterior" && sourceOf(t) === source && (t.id === pickedId || leftOf(t) > 0.009))
    .filter((t) => !q || t.description.toLocaleLowerCase("pt-BR").includes(q) || categoryById(t.categoryId).label.toLocaleLowerCase("pt-BR").includes(q))
    .slice(0, 40);
  const picked = mode === "app" ? candidates.find((t) => t.id === pickedId) ?? original(pickedId) : undefined;
  const left = picked ? leftOf(picked) : 0;
  const cancel = picked && isCard ? cancellable(data, picked, when, edit?.id) : null;
  const cancelling = cancelMode && !!cancel;

  const pick = (t: Transaction) => {
    setPickedId(t.id);
    setAmount(toInputBRL(leftOf(t)));
    setCancelMode(false);
    setSaveError(null);
  };

  const n = cancelling ? cancel!.amount : parseBRL(amount);
  const errors = {
    source: !source ? "Cadastre um cartão ou uma conta primeiro" : undefined,
    picked: mode === "app" && !picked ? "Escolha a compra reembolsada" : undefined,
    description: mode === "fora" && !description.trim() ? "Escreva o que foi reembolsado" : undefined,
    amount:
      n === null || n <= 0
        ? "Informe o valor"
        : picked && !cancelling && n > left + 0.001
          ? `O máximo é ${formatBRL(left)} (o que falta reembolsar desta compra)`
          : undefined,
  };
  const err = (k: keyof typeof errors) => (tried ? errors[k] : undefined);

  const billHint = card ? `Entra como crédito na fatura que vence em ${firstDueDate(card, when).toLocaleDateString("pt-BR", { day: "2-digit", month: "long" })}.` : undefined;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    const values: Omit<Transaction, "id"> = {
      date: when,
      description: picked ? picked.description : description.trim(),
      amount: Math.round(n! * 100) / 100,
      kind: "refund",
      // Compra antiga, fora do app: não muda o gasto de nenhuma categoria.
      categoryId: picked ? picked.categoryId : useCategory ? category : "anterior",
      cardId: isCard ? sourceId : undefined,
      accountId: isCard ? undefined : sourceId,
      refundOf: picked?.id,
      cancelFrom: cancelling ? cancel!.from : undefined,
    };
    const flag = !isCard && inBalance;
    setSaveError(null);
    if (edit) {
      const r = actions.updateTransaction(edit.id, values, { inBalance: flag });
      if (r.error) return setSaveError(r.error);
      toast.success("Reembolso atualizado");
    } else {
      const r = actions.addTransaction(values, { inBalance: flag });
      if (r.error || !r.id) return setSaveError(r.error ?? "Não foi possível salvar");
      const id = r.id;
      toast.success("Reembolso registrado", {
        description: cancelling
          ? `${cancel!.count} ${cancel!.count === 1 ? "parcela cancelada" : "parcelas canceladas"}.`
          : isCard
            ? `${formatBRL(values.amount)} de crédito no cartão ${card?.name}.`
            : flag
              ? "Só registrado: o saldo não mudou."
              : `${formatBRL(values.amount)} somados ao saldo.`,
        action: { label: "Desfazer", onClick: () => actions.deleteTransactions([id]) },
      });
    }
    onDone();
  };

  const remove = () => {
    if (!edit) return;
    actions.deleteTransactions([edit.id]);
    toast.success("Reembolso apagado");
    onDone();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Undo2 className="size-5 text-income" /> {edit ? "Editar reembolso" : "Reembolso"}
        </DialogTitle>
        <DialogDescription>Dinheiro de uma compra que voltou: crédito na fatura do cartão ou valor de volta na conta.</DialogDescription>
      </DialogHeader>

      <Field label="Onde o reembolso caiu" error={err("source")}>
        <select
          value={source}
          onChange={(e) => {
            setSource(e.target.value);
            setPickedId(undefined);
            setCancelMode(false);
          }}
          className={inputClass}
        >
          {sources.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </Field>

      <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
        {(
          [
            ["app", "Escolher uma compra"],
            ["fora", "Compra que não está no app"],
          ] as const
        ).map(([v, l]) => (
          <button key={v} type="button" onClick={() => setMode(v)} className={cn("rounded-lg py-1.5 text-xs font-medium text-muted-foreground", mode === v && "bg-card text-foreground shadow-sm")}>
            {l}
          </button>
        ))}
      </div>

      {mode === "app" ? (
        <div className="flex flex-col gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar a compra" aria-label="Buscar a compra" className={cn(inputClass, "pl-9")} />
          </div>
          <ul className={cn("flex max-h-56 flex-col overflow-y-auto rounded-xl border", err("picked") && "border-expense/60")} aria-label="Compras">
            {candidates.length === 0 && (
              <li className="px-3 py-6 text-center text-xs text-muted-foreground">
                {q ? "Nenhuma compra com esse nome." : "Nenhuma compra para reembolsar aqui."} Se for uma compra antiga, use &quot;Compra que não está no app&quot;.
              </li>
            )}
            {candidates.map((t) => {
              const cat = categoryById(t.categoryId);
              const Icon = cat.icon;
              const done = refundedAmount(data, t.id, edit?.id);
              const on = t.id === pickedId;
              return (
                <li key={t.id} className="border-b last:border-0">
                  <button
                    type="button"
                    onClick={() => pick(t)}
                    aria-pressed={on}
                    className={cn("flex w-full items-center gap-3 px-3 py-2 text-left transition-colors", on ? "bg-accent text-accent-foreground" : "hover:bg-muted")}
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg" style={{ background: `color-mix(in oklch, ${cat.color} 16%, transparent)`, color: cat.color }}>
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{t.description}</span>
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {shortDate(t.date)} · {cat.label}
                        {t.installments && t.installments > 1 ? ` · ${t.installments}x` : ""}
                        {done > 0 && <> · já reembolsado {formatBRL(done)}</>}
                      </span>
                    </span>
                    <Money value={t.amount} className="shrink-0 text-sm font-semibold" />
                  </button>
                </li>
              );
            })}
          </ul>
          {err("picked") && <span className="text-[11px] text-expense">{err("picked")}</span>}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <Field label="O que foi reembolsado" error={err("description")}>
            <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ex.: Tênis devolvido" className={inputClass} />
          </Field>
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm select-none">
            <input type="checkbox" checked={useCategory} onChange={(e) => setUseCategory(e.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" />
            <span>
              Descontar do gasto de uma categoria
              <span className="block text-[11px] text-muted-foreground">
                {useCategory ? "O valor sai do gasto da categoria no mês do reembolso." : "Desligado: compra antiga, fora do app. Não muda o gasto de nenhuma categoria."}
              </span>
            </span>
          </label>
          {useCategory && (
            <select value={category} onChange={(e) => setCategory(e.target.value as CategoryId)} aria-label="Categoria" className={inputClass}>
              {pickerCategories(category).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {cancel && (
        <div className="flex flex-col gap-2 rounded-xl border p-3 text-sm">
          <p className="text-xs font-medium text-muted-foreground">Compra parcelada: como o banco devolveu?</p>
          {[
            { on: false, title: "Crédito na fatura", text: "O valor entra como crédito e as parcelas continuam." },
            { on: true, title: `Cancelar as ${cancel.count} parcelas que faltam`, text: `Elas somem das próximas faturas (${formatBRL(cancel.amount)}).` },
          ].map((o) => (
            <label key={o.title} className="flex cursor-pointer items-start gap-3 select-none">
              <input type="radio" name="refund-mode" checked={cancelMode === o.on} onChange={() => setCancelMode(o.on)} className="mt-0.5 size-4 accent-[var(--primary)]" />
              <span>
                {o.title}
                <span className="block text-[11px] text-muted-foreground">{o.text}</span>
              </span>
            </label>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field label="Valor" error={err("amount")} hint={picked && !cancelling ? `Falta reembolsar ${formatBRL(left)}` : undefined}>
          {cancelling ? (
            <span className={cn(inputClass, "flex items-center bg-muted/40")}>{formatBRL(cancel!.amount)}</span>
          ) : (
            <MoneyField value={amount} onChange={setAmount} invalid={!!err("amount")} ariaLabel="Valor do reembolso" />
          )}
        </Field>
        <Field label="Data">
          <input type="date" value={date} max={toInputDate(now)} onChange={(e) => e.target.value && setDate(e.target.value)} className={inputClass} />
        </Field>
      </div>
      {billHint && !cancelling && <p className="-mt-2 text-[11px] text-muted-foreground">{billHint}</p>}

      {!isCard && source && (
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm select-none">
          <input type="checkbox" checked={inBalance} onChange={(e) => setInBalance(e.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" />
          <span>
            Já está no saldo da conta (só para registrar)
            <span className="block text-[11px] text-muted-foreground">
              {inBalance ? "O saldo não muda." : "Desmarcado: o valor soma no saldo da conta."}
            </span>
          </span>
        </label>
      )}

      {saveError && <p className="rounded-xl bg-expense/10 px-3 py-2 text-sm text-expense">{saveError}</p>}

      <DialogFooter className={cn(edit && "sm:justify-between")}>
        {edit && (
          <Button type="button" variant="ghost" className="gap-1.5 text-expense hover:text-expense" onClick={remove}>
            <Trash2 className="size-4" /> Apagar
          </Button>
        )}
        <div className="flex gap-2">
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancelar
          </Button>
          <Button type="submit" className="bg-gold-gradient px-5 font-semibold text-[oklch(0.22_0.03_70)]">
            {edit ? "Salvar alterações" : "Registrar reembolso"}
          </Button>
        </div>
      </DialogFooter>
    </form>
  );
}
