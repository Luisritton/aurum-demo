"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Archive, ArchiveRestore, ArrowLeft, CalendarCheck2, CalendarClock, ChevronLeft, ChevronRight, Pencil, ShoppingCart, SlidersHorizontal, Trash2, Undo2 } from "lucide-react";

import { CreditCardArt } from "@/components/home/credit-card-art";
import { Panel, PanelSkeleton } from "@/components/home/panel";
import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { CATEGORIES, categoryById } from "@/lib/categories";
import { activeInstallments, BILL_STATUS_LABEL, cardBills, cardSummary, refundedAmount, type Bill } from "@/lib/finance/calc";
import { useFinance } from "@/lib/finance/use-finance";
import { cn } from "@/lib/utils";
import { openRefund } from "@/components/refunds/refund-dialog";
import { AdjustUsedDialog } from "./adjust-used-dialog";
import { CardFormSheet } from "./card-form-sheet";
import { STATUS_STYLE } from "./cards-page";
import { ConfirmDialog, PayBillDialog } from "./dialogs";

const monthName = (d: Date) => d.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
const shortMonth = (d: Date) => d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
const fullDate = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "long" });

/** Gastos da fatura por categoria, em barras horizontais (maior para a menor). */
function CategoryBars({ bill }: { bill: Bill }) {
  const rows = CATEGORIES.map((c) => ({ c, total: bill.charges.filter((x) => x.tx.categoryId === c.id).reduce((s, x) => s + x.amount, 0) }))
    .filter((r) => r.total > 0)
    .sort((a, b) => b.total - a.total);
  const max = Math.max(...rows.map((r) => r.total), 1);
  const total = rows.reduce((s, r) => s + r.total, 0) || 1;

  if (rows.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">Nenhuma compra nesta fatura.</p>;
  return (
    <ul className="flex flex-col gap-3" aria-label="Gastos por categoria nesta fatura">
      {rows.map(({ c, total: t }) => (
        <li key={c.id}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
            <span className="flex items-center gap-2">
              <span className="size-2.5 rounded-full" style={{ background: c.color }} />
              {c.label}
            </span>
            <span className="text-xs text-muted-foreground">
              {Math.round((t / total) * 100)}% · <Money value={t} className="text-sm font-medium text-foreground" />
            </span>
          </div>
          <div className="h-2 rounded-full bg-muted">
            <div className="h-full rounded-[4px]" style={{ width: `${(t / max) * 100}%`, background: c.color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function CardDetail({ id }: { id: string }) {
  const f = useFinance();
  const router = useRouter();
  const [editing, setEditing] = React.useState(false);
  const [adjustingUsed, setAdjustingUsed] = React.useState(false);
  const [paying, setPaying] = React.useState<Bill | null>(null);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [picked, setPicked] = React.useState<number | null>(null);
  const stripRef = React.useRef<HTMLDivElement>(null);

  const card = f?.data.cards.find((c) => c.id === id);
  const bills = React.useMemo(() => (f && card ? cardBills(f.data, card, f.now) : []), [f, card]);
  const s = f && card ? cardSummary(f.data, card, f.now) : null;
  // Abre na próxima fatura a pagar.
  const defaultIndex = s ? Math.max(0, bills.findIndex((b) => b.due.getTime() === s.nextBill.due.getTime())) : 0;
  const index = picked ?? defaultIndex;
  const bill = bills[index];

  React.useEffect(() => {
    stripRef.current?.querySelector<HTMLElement>(`[data-index="${index}"]`)?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [index]);

  if (!f) return <PanelSkeleton className="h-[40rem]" />;
  if (!card || !s) {
    return (
      <div className="grid min-h-[50dvh] place-items-center text-center">
        <div>
          <p className="font-medium">Cartão não encontrado.</p>
          <Link href="/cartoes" className="mt-2 inline-block text-sm text-primary hover:underline">
            Voltar para Cartões e contas
          </Link>
        </div>
      </div>
    );
  }

  const { data, actions, now } = f;
  const installments = activeInstallments(data, card, now);
  const source = (accountId?: string) => data.accounts.find((a) => a.id === accountId)?.name;

  return (
    <div className="flex flex-col gap-5">
      <Link href="/cartoes" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Cartões e contas
      </Link>

      {s.overdue.length > 0 && (
        <div className="flex flex-col gap-3 rounded-2xl border border-expense/40 bg-expense/10 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2 text-sm font-medium text-expense">
            <AlertTriangle className="size-4 shrink-0" />
            {s.overdue.length === 1 ? "Fatura vencida" : `${s.overdue.length} faturas vencidas`}: <Money value={s.overdue.reduce((t, b) => t + b.remaining, 0)} /> em aberto.
          </p>
          <Button size="sm" variant="destructive" onClick={() => setPaying(s.overdue[0])}>
            Pagar agora
          </Button>
        </div>
      )}

      {/* Cabeçalho do cartão */}
      <section className="flex flex-col gap-5 rounded-3xl border bg-card p-5 shadow-sm sm:p-6 md:flex-row md:items-center">
        <div className="mx-auto w-full max-w-[19rem] shrink-0 md:mx-0 md:w-72">
          <CreditCardArt card={card} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="cn-font-heading text-xl font-semibold">
                {card.name}
                {card.archived && <span className="ml-2 rounded-full bg-muted px-2 py-0.5 align-middle text-[11px] font-medium text-muted-foreground">Arquivado</span>}
              </h2>
              <p className="text-xs text-muted-foreground">
                {card.brand}
                {card.tier && ` ${card.tier}`}
                {card.last4 && ` · final ${card.last4}`} · paga com {source(card.payerAccountId) ?? "—"}
              </p>
            </div>
            <div className="flex gap-1.5">
              <Button variant="outline" size="sm" className="gap-1" onClick={() => setAdjustingUsed(true)}>
                <SlidersHorizontal className="size-3.5" /> Ajustar valor usado
              </Button>
              <Button variant="outline" size="sm" className="gap-1" onClick={() => setEditing(true)}>
                <Pencil className="size-3.5" /> Editar
              </Button>
              <Button variant="outline" size="sm" className="gap-1" onClick={() => actions.setCardArchived(card.id, !card.archived)}>
                {card.archived ? <ArchiveRestore className="size-3.5" /> : <Archive className="size-3.5" />}
                {card.archived ? "Restaurar" : "Arquivar"}
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label="Apagar cartão" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="text-expense" />
              </Button>
            </div>
          </div>

          <div>
            <div className="flex items-end justify-between gap-2">
              <div>
                <p className="text-xs text-muted-foreground">Limite livre</p>
                <Money value={s.available} animate className="cn-font-heading text-3xl font-semibold" />
              </div>
              <p className="text-right text-xs text-muted-foreground">
                usado <Money value={s.used} className="font-medium text-foreground" />
                <br />
                de <Money value={card.limit} className="font-medium text-foreground" />
              </p>
            </div>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-muted">
              <div className={cn("h-full rounded-full transition-[width] duration-700", s.usedPct > 80 ? "bg-expense" : "bg-gold-gradient")} style={{ width: `${s.usedPct}%` }} />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{Math.round(s.usedPct)}% do limite usado (inclui parcelas futuras)</p>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs">
            {[
              { icon: CalendarClock, label: "Fecha", value: `Dia ${card.closingDay}` },
              { icon: CalendarCheck2, label: "Vence", value: `Dia ${card.dueDay}` },
              { icon: ShoppingCart, label: "Melhor dia", value: `Dia ${s.bestDay}` },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label} className="rounded-2xl border p-3">
                <p className="flex items-center gap-1.5 text-muted-foreground">
                  <Icon className="size-3.5" /> {label}
                </p>
                <p className="mt-1 text-sm font-semibold">{value}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 [&>*]:min-w-0">
        {/* Faturas */}
        <section className="flex flex-col rounded-3xl border bg-card p-5 shadow-sm sm:p-6 lg:col-span-8">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="cn-font-heading text-base font-semibold">Faturas</h2>
            <div className="flex gap-1">
              <Button variant="outline" size="icon-sm" className="rounded-full" aria-label="Fatura anterior" disabled={index === 0} onClick={() => setPicked(index - 1)}>
                <ChevronLeft />
              </Button>
              <Button variant="outline" size="icon-sm" className="rounded-full" aria-label="Próxima fatura" disabled={index === bills.length - 1} onClick={() => setPicked(index + 1)}>
                <ChevronRight />
              </Button>
            </div>
          </div>

          {/* Linha do tempo dos meses */}
          <div ref={stripRef} className="-mx-1 mb-5 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:thin]">
            {bills.map((b, i) => (
              <button
                key={b.due.getTime()}
                type="button"
                data-index={i}
                onClick={() => setPicked(i)}
                className={cn(
                  "flex shrink-0 flex-col items-center gap-1 rounded-xl border px-3 py-2 text-xs transition-colors",
                  i === index ? "border-primary/50 bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted",
                )}
              >
                <span className="font-medium capitalize">
                  {shortMonth(b.due)}
                  {b.due.getFullYear() !== now.getFullYear() && ` ${String(b.due.getFullYear()).slice(2)}`}
                </span>
                <span className={cn("size-1.5 rounded-full", { aberta: "bg-primary", fechada: "bg-warning", parcial: "bg-warning", paga: "bg-income", vencida: "bg-expense" }[b.status])} />
              </button>
            ))}
          </div>

          {bill && (
            <>
              <div className="flex flex-col gap-4 rounded-2xl border bg-muted/30 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="flex items-center gap-2 text-sm">
                    <span className="font-semibold first-letter:uppercase">Fatura de {monthName(bill.due)}</span>
                    <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", STATUS_STYLE[bill.status])}>{BILL_STATUS_LABEL[bill.status]}</span>
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Fecha {fullDate(bill.closing)} · vence {fullDate(bill.due)}
                  </p>
                  <Money value={bill.amount} className="cn-font-heading mt-2 block text-3xl font-semibold" />
                  {bill.paid > 0 && (
                    <p className="text-xs text-muted-foreground">
                      Pago <Money value={bill.paid} className="font-medium text-income" />
                      {bill.remaining > 0 && (
                        <>
                          {" "}· restam <Money value={bill.remaining} className="font-medium text-foreground" />
                        </>
                      )}
                    </p>
                  )}
                  {bill.carriedCredit > 0 && (
                    <p className="text-xs text-muted-foreground">
                      Já descontado: <Money value={bill.carriedCredit} className="font-medium text-income" /> de crédito que sobrou da fatura anterior.
                    </p>
                  )}
                  {bill.status === "aberta" && <p className="text-xs text-muted-foreground">Ainda recebendo compras até o fechamento.</p>}
                </div>
                <div className="flex flex-wrap gap-2 sm:flex-col sm:items-stretch">
                {bill.remaining > 0 && (
                  <Button
                    onClick={() => setPaying(bill)}
                    className={cn("h-10 px-5 font-semibold", bill.status === "vencida" ? "" : "bg-gold-gradient text-[oklch(0.22_0.03_70)]")}
                    variant={bill.status === "vencida" ? "destructive" : "default"}
                  >
                    {bill.status === "aberta" ? "Adiantar pagamento" : "Pagar fatura"}
                  </Button>
                )}
                  <Button variant="outline" className="h-10 gap-1.5" onClick={() => openRefund({ source: `card:${card.id}`, billDue: bill.due.getTime() })}>
                    <Undo2 className="size-4" /> Reembolso
                  </Button>
                </div>
              </div>

              <div className="mt-5">
                <p className="mb-2 text-xs font-medium text-muted-foreground">
                  Compras nesta fatura ({bill.charges.length})
                </p>
                {bill.charges.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">Nenhuma compra nesta fatura ainda.</p>
                ) : (
                  <ul className="flex max-h-[28rem] flex-col overflow-y-auto pr-1">
                    {bill.charges.map((c, k) => {
                      const refund = c.tx.kind === "refund";
                      const cat = categoryById(c.tx.categoryId);
                      const Icon = refund ? Undo2 : cat.icon;
                      const color = refund ? "var(--income)" : cat.color;
                      const day = c.tx.date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" });
                      return (
                        <li key={`${c.tx.id}-${k}`} className="group flex items-center gap-3 border-b border-border/60 py-2.5 last:border-0">
                          <span className="grid size-9 shrink-0 place-items-center rounded-xl" style={{ background: `color-mix(in oklch, ${color} 18%, transparent)`, color }}>
                            <Icon className="size-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">
                              {refund && <span className="text-income">Reembolso · </span>}
                              {c.tx.description}
                              {c.total > 1 && <span className="font-normal text-muted-foreground"> · parcela {c.n}/{c.total}</span>}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {refund ? `${c.tx.categoryId === "anterior" ? "Compra antiga, fora do app" : cat.label} · creditado em ${day}` : `${cat.label} · comprado em ${day}`}
                              {!refund && refundedAmount(data, c.tx.id) > 0 && (
                                <span className="text-income">
                                  {" "}· reembolsado <Money value={refundedAmount(data, c.tx.id)} /> de <Money value={c.tx.amount} />
                                </span>
                              )}
                            </p>
                          </div>
                          <Money value={c.amount} signed={refund} className={cn("text-sm font-semibold", refund && "text-income")} />
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={refund ? `Editar reembolso de ${c.tx.description}` : `Reembolsar ${c.tx.description}`}
                            title={refund ? "Editar reembolso" : "Reembolsar"}
                            className="text-muted-foreground"
                            onClick={() => openRefund(refund ? { edit: c.tx } : { txId: c.tx.id })}
                          >
                            <Undo2 className="size-3.5" />
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </>
          )}
        </section>

        <div className="flex flex-col gap-5 lg:col-span-4">
          <Panel title="Por categoria" subtitle={bill ? <span className="first-letter:uppercase">Fatura de {monthName(bill.due)}</span> : undefined}>
            {bill && <CategoryBars bill={bill} />}
          </Panel>

          <Panel title="Parcelas deste cartão" subtitle={<>Ainda a pagar: <Money value={installments.reduce((t, i) => t + i.remaining, 0)} className="font-medium text-foreground" /></>}>
            {installments.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Nenhuma compra parcelada em andamento.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {installments.map((i) => (
                  <li key={i.tx.id}>
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="truncate font-medium">{i.tx.description}</span>
                      <Money value={i.parcel} className="text-xs text-muted-foreground" />
                    </div>
                    <div className="mt-1.5 flex gap-0.5" aria-label={`${i.done} de ${i.total} parcelas pagas`}>
                      {Array.from({ length: i.total }, (_, k) => (
                        <span key={k} className={cn("h-1.5 flex-1 rounded-full", k < i.done ? "bg-primary" : "bg-muted")} />
                      ))}
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {i.done}/{i.total} pagas · faltam <Money value={i.remaining} /> · termina em {shortMonth(i.last)}/{String(i.last.getFullYear()).slice(2)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>

      <CardFormSheet open={editing} card={card} onOpenChange={setEditing} />
      <AdjustUsedDialog card={adjustingUsed ? card : null} onClose={() => setAdjustingUsed(false)} />
      <PayBillDialog card={card} bill={paying} onClose={() => setPaying(null)} />
      <ConfirmDialog
        open={confirmDelete}
        title={`Apagar ${card.name}?`}
        description={`O cartão e os gastos feitos nele serão apagados de vez, inclusive dos relatórios. Se quiser só tirar da tela e manter o histórico, use "Arquivar".`}
        confirmLabel="Apagar cartão"
        onConfirm={() => {
          router.push("/cartoes");
          actions.deleteCard(card.id);
        }}
        onClose={() => setConfirmDelete(false)}
      />
    </div>
  );
}
