"use client";

import * as React from "react";
import { Info, Plus, X } from "lucide-react";
import { toast } from "sonner";

import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cardSummary } from "@/lib/finance/calc";
import { openingInfo, planOpening } from "@/lib/finance/opening";
import type { CreditCard } from "@/lib/finance/types";
import { useFinance } from "@/lib/finance/use-finance";
import { formatBRL, parseBRL, toInputBRL } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Field, MoneyField, inputClass } from "./form-bits";

const dm = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
const monthOf = (d: Date) => d.toLocaleDateString("pt-BR", { month: "long" });

type NewRow = { key: string; name: string; parcel: string; left: string };

function AdjustUsedForm({ card, onDone, isNew }: { card: CreditCard; onDone: () => void; isNew?: boolean }) {
  const f = useFinance()!;
  const info = React.useMemo(() => openingInfo(f.data, card, f.now), [f.data, card, f.now]);

  const [closed, setClosed] = React.useState(info.closedBill ? toInputBRL(info.closedBill.remaining) : "");
  const [open, setOpen] = React.useState(toInputBRL(info.openBill.remaining));
  const [removeIds, setRemoveIds] = React.useState<string[]>([]);
  const [rows, setRows] = React.useState<NewRow[]>([]);
  const [noDetail, setNoDetail] = React.useState(false);
  const [lump, setLump] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  const closedN = info.closedBill ? parseBRL(closed) : 0;
  const openN = parseBRL(open);
  const lumpN = noDetail ? parseBRL(lump) ?? 0 : 0;
  const parsedRows = rows.map((r) => ({ name: r.name.trim(), parcel: parseBRL(r.parcel), left: Number(r.left) }));
  const rowsValid = parsedRows.every((r) => r.name && r.parcel !== null && r.parcel > 0 && Number.isInteger(r.left) && r.left >= 1 && r.left <= 48);

  const keptOld = info.oldInstallments.filter((o) => !removeIds.includes(o.tx.id));
  // Prévia: limite usado de hoje + as mudanças feitas nesta janela.
  const usedNow = React.useMemo(() => cardSummary(f.data, card, f.now).used, [f.data, card, f.now]);
  const removedTotal = info.oldInstallments.filter((o) => removeIds.includes(o.tx.id)).reduce((s, o) => s + o.remaining, 0);
  const addedTotal = parsedRows.reduce((s, r) => s + (r.parcel ?? 0) * (Number.isFinite(r.left) ? r.left : 0), 0) + lumpN;
  const usedPreview =
    usedNow +
    (info.closedBill ? (closedN ?? info.closedBill.remaining) - info.closedBill.remaining : 0) +
    ((openN ?? info.openBill.remaining) - info.openBill.remaining) -
    removedTotal +
    addedTotal;

  const addRow = () => setRows((r) => [...r, { key: crypto.randomUUID(), name: "", parcel: "", left: "" }]);
  const setRow = (key: string, patch: Partial<NewRow>) => setRows((r) => r.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if ((info.closedBill && closedN === null) || openN === null) return setError("Preencha os valores das faturas (pode ser 0).");
    if (!rowsValid) return setError("Confira as parcelas: nome, valor da parcela e quantas faltam (1 a 48).");
    const plan = planOpening(f.data, card, f.now, {
      closed: info.closedBill ? closedN! : undefined,
      open: openN,
      newInstallments: parsedRows.map((r) => ({ name: r.name, parcel: r.parcel!, left: r.left })),
      lump: lumpN || undefined,
      removeIds,
    });
    if ("error" in plan) return setError(plan.error);
    if (!plan.add.length && !plan.update.length && !plan.remove.length) {
      onDone();
      return;
    }
    f.actions.applyOpening(plan);
    toast.success("Valor usado ajustado", { description: `${card.name}: faturas e parcelas atualizadas.` });
    onDone();
  };

  return (
    <form onSubmit={submit} className="flex max-h-[80dvh] flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{isNew ? "Já usado neste cartão" : "Ajustar valor usado"} · {card.name}</DialogTitle>
        <DialogDescription>Informe o que já está no cartão e não foi lançado no app. Os valores estão no aplicativo do banco.</DialogDescription>
      </DialogHeader>

      <div className="-mx-1 flex flex-col gap-4 overflow-y-auto px-1">
        {info.closedBill && (
          <Field label={`Fatura fechada a pagar · fechou ${dm(info.closedBill.closing)}, vence ${dm(info.closedBill.due)}`}>
            <MoneyField value={closed} onChange={setClosed} ariaLabel="Fatura fechada a pagar" autoFocus />
          </Field>
        )}
        <Field label={`Fatura atual (aberta) · fecha ${dm(info.openBill.closing)}, vence ${dm(info.openBill.due)}`} hint="O que você gastou desde o último fechamento.">
          <MoneyField value={open} onChange={setOpen} ariaLabel="Fatura atual" autoFocus={!info.closedBill} />
        </Field>

        {/* Parcelas de compras antigas */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Parcelas de compras antigas (opcional)</span>
            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground select-none">
              <input type="checkbox" checked={noDetail} onChange={(e) => setNoDetail(e.target.checked)} className="size-3.5 accent-[var(--primary)]" />
              Não sei detalhar
            </label>
          </div>

          {keptOld.length > 0 && (
            <ul className="flex flex-col gap-1.5">
              {keptOld.map((o) => (
                <li key={o.tx.id} className="flex items-center gap-2 rounded-xl border px-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">{o.lump ? "Parcelas sem detalhe" : o.tx.description}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {o.lump ? "total" : `${formatBRL(o.parcel)} · faltam ${o.left}`}
                  </span>
                  <Money value={o.remaining} className="shrink-0 text-xs font-medium" />
                  <button type="button" onClick={() => setRemoveIds((r) => [...r, o.tx.id])} aria-label={`Remover ${o.tx.description}`} className="text-muted-foreground hover:text-expense">
                    <X className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {noDetail ? (
            <Field label={`Total que falta das parcelas · entra na fatura de ${monthOf(info.nextDue)}`}>
              <MoneyField value={lump} onChange={setLump} ariaLabel="Total que falta das parcelas" />
            </Field>
          ) : (
            <>
              {rows.map((r) => (
                <div key={r.key} className="grid grid-cols-[1fr_6.5rem_4.5rem_auto] items-center gap-1.5">
                  <input value={r.name} onChange={(e) => setRow(r.key, { name: e.target.value })} placeholder="Ex.: Notebook" aria-label="Nome da compra" className={cn(inputClass, "h-9 px-2.5")} />
                  <input value={r.parcel} onChange={(e) => setRow(r.key, { parcel: e.target.value })} inputMode="decimal" placeholder="Parcela R$" aria-label="Valor da parcela" className={cn(inputClass, "money h-9 px-2.5")} />
                  <input value={r.left} onChange={(e) => setRow(r.key, { left: e.target.value.replace(/\D/g, "").slice(0, 2) })} inputMode="numeric" placeholder="Faltam" aria-label="Parcelas que faltam" className={cn(inputClass, "h-9 px-2.5")} />
                  <button type="button" onClick={() => setRows((x) => x.filter((y) => y.key !== r.key))} aria-label="Remover linha" className="text-muted-foreground hover:text-expense">
                    <X className="size-4" />
                  </button>
                </div>
              ))}
              <button type="button" onClick={addRow} className="flex items-center justify-center gap-1.5 rounded-xl border border-dashed py-2 text-xs font-medium text-muted-foreground hover:border-primary/40 hover:text-foreground">
                <Plus className="size-3.5" /> Adicionar compra parcelada
              </button>
              {rows.length > 0 && (
                <p className="text-[11px] text-muted-foreground">A próxima parcela de cada compra cai na fatura atual (vence {dm(info.openBill.due)}).</p>
              )}
            </>
          )}
        </div>

        <div className="flex items-start gap-2 rounded-xl bg-muted/60 p-3 text-[11px] text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          <span>
            Esses valores aparecem como &quot;Saldo anterior ao app&quot;: contam no limite e nas faturas, mas não entram no gráfico de categorias nem no gasto do mês.
          </span>
        </div>

        <div className="flex items-center justify-between rounded-xl border p-3 text-sm">
          <span className="text-muted-foreground">Limite usado vai ficar</span>
          <span>
            <Money value={usedPreview} className="font-semibold" /> <span className="text-xs text-muted-foreground">de {formatBRL(card.limit)}</span>
          </span>
        </div>

        {error && <p className="rounded-xl bg-expense/10 px-3 py-2 text-sm text-expense">{error}</p>}
      </div>

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          {isNew ? "Agora não" : "Cancelar"}
        </Button>
        <Button type="submit" className="bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)]">
          Salvar
        </Button>
      </DialogFooter>
    </form>
  );
}

export function AdjustUsedDialog({ card, onClose, isNew }: { card: CreditCard | null; onClose: () => void; isNew?: boolean }) {
  return (
    <Dialog open={!!card} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">{card && <AdjustUsedForm key={card.id} card={card} onDone={onClose} isNew={isNew} />}</DialogContent>
    </Dialog>
  );
}
