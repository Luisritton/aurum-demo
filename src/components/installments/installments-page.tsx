"use client";

import * as React from "react";
import Link from "next/link";
import { Calculator, CheckCircle2, CreditCard, FastForward, Landmark, MoreHorizontal, Pencil, Plus, Trash2, Undo2, Users } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/cards/dialogs";
import { Field, MoneyField, inputClass } from "@/components/cards/form-bits";
import { PayFixedBillDialog, type PayTarget } from "@/components/fixed-bills/pay-fixed-bill-dialog";
import { Panel, PanelSkeleton } from "@/components/home/panel";
import { Money } from "@/components/money";
import { StackedBars } from "@/components/reports/charts";
import { TransactionDialog } from "@/components/shell/quick-add";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAppState } from "@/lib/app-state";
import { categoryById } from "@/lib/categories";
import { activeCards } from "@/lib/finance/calc";
import { cardPlans, debtPlans, installmentTimeline, monthlyIncome, otherPlans, simulatePurchase, type CardPlan, type DebtPlan, type OtherPlan } from "@/lib/finance/installments";
import { monthShortLabel } from "@/lib/finance/reports";
import type { FixedBill, Transaction } from "@/lib/finance/types";
import { useFinance } from "@/lib/finance/use-finance";
import { formatBRL, formatMonth, parseBRL } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DebtFormDialog } from "./debt-dialogs";

/** Cores fixas por grupo, na ordem: cartões, pessoas, outros. */
const PALETTE = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];
const monthYear = (d: Date) => `${monthShortLabel(d.getFullYear(), d.getMonth())}/${String(d.getFullYear()).slice(2)}`;
const dm = (d: Date) => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;

function Tile({ label, children, hint }: { label: string; children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-3xl border bg-card p-4 shadow-sm">
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="cn-font-heading truncate text-xl font-semibold">{children}</div>
      {hint && <p className="truncate text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Progress({ value, total, done }: { value: number; total: number; done?: boolean }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={value} aria-valuemax={total} aria-label={`${value} de ${total} parcelas`}>
      <div className={cn("h-full rounded-full transition-[width] duration-700", done ? "bg-income" : "bg-primary")} style={{ width: `${(value / total) * 100}%` }} />
    </div>
  );
}

function Chip({ children, tone = "muted" }: { children: React.ReactNode; tone?: "muted" | "gold" | "good" | "bad" }) {
  const cls = { muted: "bg-muted text-muted-foreground", gold: "bg-primary/12 text-primary", good: "bg-income/15 text-income", bad: "bg-expense/15 text-expense" }[tone];
  return <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium", cls)}>{children}</span>;
}

type Filter = "all" | "pessoas" | "outros" | `card:${string}`;

export function InstallmentsPage() {
  const f = useFinance();
  const { privacy } = useAppState();
  const [tab, setTab] = React.useState<"ativos" | "terminados">("ativos");
  const [filter, setFilter] = React.useState<Filter>("all");
  const [picked, setPicked] = React.useState<number | null>(null);
  const [debtForm, setDebtForm] = React.useState<{ open: boolean; bill?: FixedBill }>({ open: false });
  const [paying, setPaying] = React.useState<PayTarget | null>(null);
  const [editingTx, setEditingTx] = React.useState<Transaction | null>(null);
  const [removeTx, setRemoveTx] = React.useState<Transaction | null>(null);
  const [removeDebt, setRemoveDebt] = React.useState<FixedBill | null>(null);
  const [anticipating, setAnticipating] = React.useState<CardPlan | null>(null);
  const [simOpen, setSimOpen] = React.useState(false);

  if (!f) return <PanelSkeleton className="h-[40rem]" />;
  const { data, actions, now } = f;

  const allCards = cardPlans(data, now);
  const allDebts = debtPlans(data, now);
  const others = otherPlans(data, now);
  const { months, groups } = installmentTimeline(data, now);
  const income = monthlyIncome(data);

  const showCard = (p: CardPlan) => filter === "all" || filter === `card:${p.card.id}`;
  const showDebts = filter === "all" || filter === "pessoas";
  const showOthers = filter === "all" || filter === "outros";
  const cardsActive = allCards.filter((p) => !p.finished && showCard(p)).sort((a, b) => a.last.getTime() - b.last.getTime());
  const debtsActive = showDebts ? allDebts.filter((d) => !d.finished).sort((a, b) => a.last.getTime() - b.last.getTime()) : [];
  const othersShown = showOthers ? others.sort((a, b) => a.last.getTime() - b.last.getTime()) : [];
  const finished = [
    ...allCards.filter((p) => p.finished && showCard(p)),
    ...(showDebts ? allDebts.filter((d) => d.finished) : []),
  ].sort((a, b) => b.last.getTime() - a.last.getTime());

  // Grupos do gráfico, com cor fixa pela ordem (não muda com o filtro).
  const colored = groups.map((g, i) => ({ ...g, color: PALETTE[i % PALETTE.length] }));
  const visibleGroups = colored.filter((g) => filter === "all" || g.key === filter);
  const values = months.map((mo) => Object.fromEntries(visibleGroups.map((g) => [g.key, mo.byGroup[g.key] ?? 0])));
  const monthTotal = (i: number) => visibleGroups.reduce((s, g) => s + (months[i]?.byGroup[g.key] ?? 0), 0);
  // Tira os meses do fim que ficaram vazios com o filtro.
  let lastUsed = months.length - 1;
  while (lastUsed > 0 && monthTotal(lastUsed) === 0) lastUsed--;
  const shownMonths = months.slice(0, lastUsed + 1);
  const pctIncome = (v: number) => (income > 0 ? Math.round((v / income) * 100) : null);

  const remaining =
    cardsActive.reduce((s, p) => s + p.remaining, 0) + debtsActive.reduce((s, d) => s + d.remaining, 0) + othersShown.reduce((s, o) => s + o.remaining, 0);
  const activeCount = cardsActive.length + debtsActive.length + othersShown.length;
  const lastDate = [...cardsActive, ...debtsActive, ...othersShown].reduce<Date | null>((a, p) => (!a || p.last > a ? p.last : a), null);
  const nextMonth = shownMonths.length > 1 ? monthTotal(1) : 0;
  const sel = picked !== null && picked < shownMonths.length ? picked : 0;
  const selItems = shownMonths[sel]?.items.filter((it) => visibleGroups.some((g) => g.key === it.group)) ?? [];
  const groupColor = (key: string) => colored.find((g) => g.key === key)?.color ?? "var(--muted-foreground)";

  const filterOptions: { value: Filter; label: string }[] = [
    { value: "all", label: "Todos" },
    ...activeCards(data)
      .filter((c) => allCards.some((p) => p.card.id === c.id))
      .map((c) => ({ value: `card:${c.id}` as Filter, label: `Cartão ${c.name}` })),
    ...(allDebts.length ? [{ value: "pessoas" as Filter, label: "Com outras pessoas" }] : []),
    ...(others.length ? [{ value: "outros" as Filter, label: "Outros parcelamentos" }] : []),
  ];

  const undoLast = (d: DebtPlan) => {
    const last = [...d.parcels].reverse().find((p) => p.paidKey && p.paidKey.split(":").length > 3);
    if (!last?.paidKey) return toast("Nenhum pagamento feito pelo app para desfazer.");
    actions.undoFixedBill(last.paidKey);
    toast.success("Pagamento desfeito", { description: "O valor voltou para a conta." });
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Filtro e ações */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <select value={filter} onChange={(e) => setFilter(e.target.value as Filter)} className={cn(inputClass, "h-9 w-auto min-w-44")} aria-label="Filtrar parcelamentos">
          {filterOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setSimOpen(true)}>
            <Calculator className="size-4" /> Posso parcelar?
          </Button>
          <Button size="sm" className="gap-1.5 bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)]" onClick={() => setDebtForm({ open: true })}>
            <Plus className="size-4" /> Parcelamento com outra pessoa
          </Button>
        </div>
      </div>

      {/* Resumo */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Tile label="Falta pagar" hint="Somando todas as parcelas">
          <Money value={remaining} />
        </Tile>
        <Tile label="Próximo mês já tem" hint={pctIncome(nextMonth) !== null && nextMonth > 0 ? `${pctIncome(nextMonth)}% da sua renda` : "em parcelas"}>
          <Money value={nextMonth} />
        </Tile>
        <Tile label="Em andamento" hint={activeCount === 1 ? "parcelamento" : "parcelamentos"}>
          {activeCount}
        </Tile>
        <Tile label="Livre de todas em" hint={lastDate ? `última parcela dia ${dm(lastDate)}` : "nenhuma parcela"}>
          {lastDate ? formatMonth(lastDate) : "—"}
        </Tile>
      </div>

      {/* Próximos meses */}
      {shownMonths.some((_, i) => monthTotal(i) > 0) && (
        <Panel title="Próximos meses" subtitle="Quanto cada mês já tem de parcelas. Toque num mês para ver quais são.">
          <div className="flex flex-col gap-4">
            {visibleGroups.length > 1 && (
              <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                {visibleGroups.map((g) => (
                  <li key={g.key} className="flex items-center gap-1.5">
                    <span className="size-2.5 rounded-[3px]" style={{ background: g.color }} />
                    {g.label}
                  </li>
                ))}
              </ul>
            )}
            <StackedBars
              labels={shownMonths.map((mo) => monthYear(mo.month))}
              groups={visibleGroups}
              values={values.slice(0, shownMonths.length)}
              activeIndex={sel}
              onPick={setPicked}
              ariaLabel="Parcelas em cada um dos próximos meses"
              tipExtra={(i) =>
                pctIncome(monthTotal(i)) !== null ? <p className="mt-0.5 text-muted-foreground">{pctIncome(monthTotal(i))}% da renda</p> : null
              }
            />
            <div className="rounded-2xl border bg-muted/30 p-3">
              <p className="mb-2 flex flex-wrap items-baseline justify-between gap-2 text-sm font-medium">
                <span>{formatMonth(shownMonths[sel].month)}</span>
                <span className="text-xs text-muted-foreground">
                  <Money value={monthTotal(sel)} className="font-semibold text-foreground" />
                  {pctIncome(monthTotal(sel)) !== null && ` · ${pctIncome(monthTotal(sel))}% da renda`}
                </span>
              </p>
              {selItems.length === 0 ? (
                <p className="text-xs text-muted-foreground">Nenhuma parcela neste mês.</p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {selItems.map((it, k) => (
                    <li key={k} className="flex items-center gap-2 text-sm">
                      <span className="size-2 shrink-0 rounded-full" style={{ background: groupColor(it.group) }} />
                      <span className="min-w-0 flex-1 truncate">{it.label}</span>
                      <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">{it.detail}</span>
                      <Money value={it.amount} className="shrink-0 font-medium tabular-nums" />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </Panel>
      )}

      {/* Abas */}
      <div className="grid w-full grid-cols-2 gap-1 rounded-2xl bg-muted p-1 sm:w-80">
        {(
          [
            ["ativos", "Em andamento"],
            ["terminados", "Terminadas"],
          ] as const
        ).map(([v, l]) => (
          <button key={v} type="button" onClick={() => setTab(v)} className={cn("rounded-xl py-2 text-sm font-medium text-muted-foreground", tab === v && "bg-card text-foreground shadow-sm")}>
            {l}
          </button>
        ))}
      </div>

      {tab === "ativos" ? (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          {(filter === "all" || filter.startsWith("card:")) && (
            <Panel
              className={cn(filter === "all" && "xl:col-span-2")}
              title="Nos seus cartões"
              subtitle={cardsActive.length ? <>Falta pagar: <Money value={cardsActive.reduce((s, p) => s + p.remaining, 0)} className="font-medium text-foreground" /></> : undefined}
            >
              {cardsActive.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma compra parcelada em andamento. Parcele no &quot;+&quot; escolhendo um cartão.</p>
              ) : (
                <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  {cardsActive.map((p) => (
                    <CardRow key={p.id} p={p} onEdit={() => setEditingTx(p.tx)} onDelete={() => setRemoveTx(p.tx)} onAnticipate={() => setAnticipating(p)} />
                  ))}
                </ul>
              )}
            </Panel>
          )}
          {showDebts && (
            <Panel
              title="Com outras pessoas"
              subtitle={debtsActive.length ? <>Falta pagar: <Money value={debtsActive.reduce((s, d) => s + d.remaining, 0)} className="font-medium text-foreground" /></> : "Compras no cartão de alguém, pagas a essa pessoa todo mês"}
              action={
                <Button variant="ghost" size="sm" className="gap-1 text-primary" onClick={() => setDebtForm({ open: true })}>
                  <Plus className="size-4" /> Novo
                </Button>
              }
            >
              {debtsActive.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nada por aqui. Comprou no cartão de alguém? Cadastre aqui ou no &quot;+&quot;, em &quot;Cartão de outra pessoa&quot;.</p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {debtsActive.map((d) => (
                    <DebtRow
                      key={d.id}
                      d={d}
                      now={now}
                      onPay={() => d.next && setPaying({ bill: d.bill, due: d.next.due })}
                      onEdit={() => setDebtForm({ open: true, bill: d.bill })}
                      onUndo={() => undoLast(d)}
                      onDelete={() => setRemoveDebt(d.bill)}
                    />
                  ))}
                </ul>
              )}
            </Panel>
          )}
          {showOthers && (
            <Panel title="Outros parcelamentos" subtitle="Empréstimos e financiamentos: contas fixas com data de fim">
              {othersShown.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Empréstimo ou financiamento? Cadastre em{" "}
                  <Link href="/contas-fixas" className="text-primary hover:underline">
                    Contas fixas
                  </Link>{" "}
                  com a data de término, e ele aparece aqui.
                </p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {othersShown.map((o) => (
                    <OtherRow key={o.id} o={o} />
                  ))}
                </ul>
              )}
            </Panel>
          )}
        </div>
      ) : (
        <Panel title="Terminadas" subtitle="Compras e parcelamentos já quitados">
          {finished.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum parcelamento terminou ainda.</p>
          ) : (
            <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {finished.map((p) => (
                <li key={p.id} className="flex items-center gap-3 rounded-2xl border p-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-income/12 text-income">
                    <CheckCircle2 className="size-4.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{p.kind === "card" ? p.tx.description : `${p.bill.name} · ${p.bill.person}`}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {p.kind === "card" ? `Cartão ${p.card.name}` : "Com outra pessoa"} · {p.total}x de {privacy ? "R$ •••" : formatBRL(p.parcel)} · terminou em {monthYear(p.last)}
                    </p>
                  </div>
                  <Chip tone="good">Quitado ✓</Chip>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      <DebtFormDialog open={debtForm.open} bill={debtForm.bill} onClose={() => setDebtForm({ open: false })} />
      <PayFixedBillDialog target={paying} onClose={() => setPaying(null)} />
      <TransactionDialog
        open={!!editingTx}
        onOpenChange={(o) => !o && setEditingTx(null)}
        tx={editingTx ?? undefined}
        onDelete={() => {
          setRemoveTx(editingTx);
          setEditingTx(null);
        }}
      />
      <ConfirmDialog
        open={!!removeTx}
        title="Apagar compra parcelada?"
        description={removeTx ? `"${removeTx.description}" sai de todas as faturas, inclusive das parcelas já cobradas.` : ""}
        confirmLabel="Apagar"
        onConfirm={() => {
          if (!removeTx) return;
          actions.deleteTransactions([removeTx.id]);
          toast.success("Compra apagada");
        }}
        onClose={() => setRemoveTx(null)}
      />
      <ConfirmDialog
        open={!!removeDebt}
        title="Apagar parcelamento?"
        description={removeDebt ? `"${removeDebt.name} · ${removeDebt.person}" sai da lista. As parcelas que você já pagou continuam nos seus lançamentos.` : ""}
        confirmLabel="Apagar"
        onConfirm={() => {
          if (!removeDebt) return;
          actions.deleteFixedBill(removeDebt.id);
          toast.success("Parcelamento apagado");
        }}
        onClose={() => setRemoveDebt(null)}
      />
      <AnticipateDialog plan={anticipating} onClose={() => setAnticipating(null)} />
      <SimulatorDialog open={simOpen} onClose={() => setSimOpen(false)} />
    </div>
  );
}

/* ---------- Linhas ---------- */

function RowMenu({ children }: { children: React.ReactNode }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Mais opções" className="shrink-0" />}>
        <MoreHorizontal className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function CardRow({ p, onEdit, onDelete, onAnticipate }: { p: CardPlan; onEdit: () => void; onDelete: () => void; onAnticipate: () => void }) {
  const cat = categoryById(p.tx.categoryId);
  const Icon = p.tx.categoryId === "anterior" ? CreditCard : cat.icon;
  const canAnticipate = p.total - p.current >= 1;
  return (
    <li className="flex flex-col gap-2.5 rounded-2xl border p-3">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted">
          <Icon className="size-4.5" style={{ color: p.tx.categoryId === "anterior" ? undefined : cat.color }} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm font-medium">
            <span className="truncate">{p.tx.description}</span>
            {p.endsThisMonth && <Chip tone="gold">Última parcela</Chip>}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            Cartão {p.card.name} · comprado em {dm(p.tx.date)}
          </p>
        </div>
        <Chip>
          {p.current}/{p.total}
        </Chip>
        <RowMenu>
          <DropdownMenuItem onClick={onEdit}>
            <Pencil className="size-4" /> Editar
          </DropdownMenuItem>
          {canAnticipate && (
            <DropdownMenuItem onClick={onAnticipate}>
              <FastForward className="size-4" /> Antecipar parcelas
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={onDelete}>
            <Trash2 className="size-4" /> Apagar
          </DropdownMenuItem>
        </RowMenu>
      </div>
      <Progress value={p.done} total={p.total} />
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span>
          <Money value={p.parcel} className="font-medium text-foreground" />
          /mês
        </span>
        <span>
          falta <Money value={p.remaining} className="font-medium text-foreground" />
        </span>
        <span>termina em {monthYear(p.last)}</span>
      </div>
    </li>
  );
}

function DebtRow({ d, now, onPay, onEdit, onUndo, onDelete }: { d: DebtPlan; now: Date; onPay: () => void; onEdit: () => void; onUndo: () => void; onDelete: () => void }) {
  const next = d.next!;
  const days = Math.round((new Date(next.due.getFullYear(), next.due.getMonth(), next.due.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000);
  const status = d.late ? (
    <Chip tone="bad">Atrasada</Chip>
  ) : days === 0 ? (
    <Chip tone="gold">Vence hoje</Chip>
  ) : (
    <span className="text-xs text-muted-foreground">vence dia {dm(next.due)}</span>
  );
  return (
    <li className="flex flex-col gap-2.5 rounded-2xl border p-3">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted">
          <Users className="size-4.5 text-muted-foreground" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm font-medium">
            <span className="truncate">{d.bill.name}</span>
            {d.endsThisMonth && <Chip tone="gold">Última parcela</Chip>}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            Com {d.bill.person} · dia {d.bill.dueDay}
          </p>
        </div>
        <Chip>
          {next.n}/{d.total}
        </Chip>
        <RowMenu>
          <DropdownMenuItem onClick={onEdit}>
            <Pencil className="size-4" /> Editar
          </DropdownMenuItem>
          {d.paidCount > 0 && (
            <DropdownMenuItem onClick={onUndo}>
              <Undo2 className="size-4" /> Desfazer último pagamento
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={onDelete}>
            <Trash2 className="size-4" /> Apagar
          </DropdownMenuItem>
        </RowMenu>
      </div>
      <Progress value={d.paidCount} total={d.total} />
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 text-xs text-muted-foreground">
        <span>
          <Money value={d.parcel} className="font-medium text-foreground" />
          /mês · falta <Money value={d.remaining} className="font-medium text-foreground" /> · termina em {monthYear(d.last)}
        </span>
        <span className="flex items-center gap-2">
          {status}
          <Button size="sm" variant="outline" className="h-7" onClick={onPay}>
            Paguei
          </Button>
        </span>
      </div>
    </li>
  );
}

function OtherRow({ o }: { o: OtherPlan }) {
  return (
    <li className="flex items-start gap-3 rounded-2xl border p-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted">
        <Landmark className="size-4.5 text-muted-foreground" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline gap-2 text-sm font-medium">
          <span className="min-w-0 flex-1 truncate">{o.bill.name}</span>
          <Money value={o.remaining} className="shrink-0" />
        </p>
        <p className="text-xs text-muted-foreground">
          <Money value={o.parcel} />
          /mês · {o.monthsLeft} {o.monthsLeft === 1 ? "mês" : "meses"} · termina em {monthYear(o.last)}
        </p>
        <Link href="/contas-fixas" className="mt-1 inline-block text-[11px] text-primary hover:underline">
          Editar em Contas fixas
        </Link>
      </div>
    </li>
  );
}

/* ---------- Antecipar parcelas ---------- */

function AnticipateDialog({ plan, onClose }: { plan: CardPlan | null; onClose: () => void }) {
  return (
    <Dialog open={!!plan} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">{plan && <AnticipateForm key={plan.id} plan={plan} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

function AnticipateForm({ plan, onDone }: { plan: CardPlan; onDone: () => void }) {
  const f = useFinance()!;
  // A parcela da próxima fatura já está lá; dá para adiantar as que vêm depois.
  const max = plan.total - plan.current;
  const [count, setCount] = React.useState(max);
  const [discount, setDiscount] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const gross = Math.round(plan.parcel * count * 100) / 100;
  const disc = parseBRL(discount) ?? 0;
  const pay = Math.round((gross - disc) * 100) / 100;
  const firstMoved = plan.total - count + 1;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const r = f.actions.anticipateInstallments({ txId: plan.id, count, discount: disc, date: f.now });
    if (r.error) return setError(r.error);
    toast.success(`${count} ${count === 1 ? "parcela antecipada" : "parcelas antecipadas"}`, { description: `${formatBRL(pay)} entram na fatura aberta do ${plan.card.name}.` });
    onDone();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>Antecipar parcelas</DialogTitle>
        <DialogDescription>
          {plan.tx.description} · Cartão {plan.card.name}. As últimas parcelas saem das faturas futuras e entram, juntas, na fatura aberta.
        </DialogDescription>
      </DialogHeader>
      <Field label="Quantas parcelas adiantar">
        <select value={count} onChange={(e) => setCount(Number(e.target.value))} className={inputClass}>
          {Array.from({ length: max }, (_, i) => i + 1).map((k) => (
            <option key={k} value={k}>
              {k === max ? `Todas depois da ${plan.current}/${plan.total} (${k})` : `${k} ${k === 1 ? "parcela" : "parcelas"} (a partir da ${plan.total - k + 1}/${plan.total})`}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Desconto que o banco deu (opcional)" hint={`Sem desconto: ${formatBRL(gross)}`}>
        <MoneyField value={discount} onChange={setDiscount} ariaLabel="Desconto" />
      </Field>
      <div className="rounded-2xl bg-muted/50 p-3 text-sm">
        <p className="flex justify-between">
          <span className="text-muted-foreground">Vai para a fatura aberta</span>
          <span className="font-semibold">{formatBRL(pay)}</span>
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {count === max ? `A compra termina na parcela ${plan.current}/${plan.total}.` : `As parcelas ${firstMoved} a ${plan.total} saem das faturas futuras.`}
          {disc > 0 && ` Economia de ${formatBRL(disc)}.`}
        </p>
      </div>
      {error && <p className="rounded-xl bg-expense/10 px-3 py-2 text-sm text-expense">{error}</p>}
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" className="bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)]">
          Antecipar
        </Button>
      </DialogFooter>
    </form>
  );
}

/* ---------- Simulador "Posso parcelar?" ---------- */

function SimulatorDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ready = !!useFinance();
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">{open && ready && <SimulatorForm onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

function SimulatorForm({ onDone }: { onDone: () => void }) {
  const f = useFinance()!;
  const { privacy } = useAppState();
  const cards = activeCards(f.data);
  const [amount, setAmount] = React.useState("");
  const [count, setCount] = React.useState(10);
  const [cardId, setCardId] = React.useState(cards[0]?.id ?? "");
  const [description, setDescription] = React.useState("");
  const [tried, setTried] = React.useState(false);
  const n = parseBRL(amount) ?? 0;
  const sim = cardId && n > 0 ? simulatePurchase(f.data, f.now, cardId, n, count) : null;
  const base = installmentTimeline(f.data, f.now);
  const income = monthlyIncome(f.data);

  if (!cards.length) return <p className="p-2 text-sm text-muted-foreground">Cadastre um cartão para simular.</p>;

  // Comparação mês a mês: parcelas que você já tem × com a compra nova.
  const rows = sim
    ? sim.timeline.months
        .slice(0, Math.max(6, sim.timeline.months.findIndex((mo) => mo.month.getFullYear() === sim.last.getFullYear() && mo.month.getMonth() === sim.last.getMonth()) + 1))
        .map((mo) => {
        const before = base.months.find((b) => b.month.getTime() === mo.month.getTime())?.total ?? 0;
        return { month: mo.month, before, after: mo.total };
      })
    : [];
  const peak = rows.reduce((a, r) => Math.max(a, r.after), 0);
  const peakPct = income > 0 ? Math.round((peak / income) * 100) : null;

  const register = () => {
    setTried(true);
    if (!description.trim() || !sim) return;
    const r = f.actions.addTransaction({ date: f.now, description: description.trim(), amount: n, kind: "expense", categoryId: "compras", cardId, installments: count > 1 ? count : undefined });
    if (r.error) return toast.error(r.error);
    toast.success("Compra registrada", { description: `${count}x de ${formatBRL(sim.parcel)} · categoria Compras (dá para trocar em Lançamentos).` });
    onDone();
  };

  return (
    <div className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>Posso parcelar?</DialogTitle>
        <DialogDescription>Veja como ficariam suas próximas faturas e o limite antes de comprar. Nada é salvo até você tocar em &quot;Registrar compra&quot;.</DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-[1fr_auto] gap-3">
        <Field label="Valor da compra">
          <MoneyField value={amount} onChange={setAmount} autoFocus ariaLabel="Valor da compra" />
        </Field>
        <Field label="Parcelas">
          <select value={count} onChange={(e) => setCount(Number(e.target.value))} className={cn(inputClass, "w-24")}>
            {Array.from({ length: 24 }, (_, i) => i + 1).map((k) => (
              <option key={k} value={k}>
                {k === 1 ? "À vista" : `${k}x`}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Cartão">
        <select value={cardId} onChange={(e) => setCardId(e.target.value)} className={inputClass}>
          {cards.map((c) => (
            <option key={c.id} value={c.id}>
              Cartão {c.name}
            </option>
          ))}
        </select>
      </Field>

      {sim && (
        <div className="flex flex-col gap-3 rounded-2xl border bg-muted/30 p-3">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-xs text-muted-foreground">Parcela</p>
              <p className="font-semibold">
                {count}x de {privacy ? "R$ •••" : formatBRL(sim.parcel)}
              </p>
              <p className="text-[11px] text-muted-foreground">
                de {monthYear(sim.first)} a {monthYear(sim.last)}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Limite livre depois</p>
              <p className={cn("font-semibold", !sim.fits && "text-expense")}>{privacy ? "R$ •••" : formatBRL(sim.availableAfter)}</p>
              <p className="text-[11px] text-muted-foreground">hoje: {privacy ? "R$ •••" : formatBRL(sim.availableBefore)}</p>
            </div>
          </div>
          {!sim.fits && <p className="rounded-xl bg-expense/10 px-3 py-2 text-xs text-expense">O limite do cartão não é suficiente para esta compra.</p>}
          {count > 1 && (
            <>
              <p className="text-xs text-muted-foreground">
                Parcelas por mês com a compra{peakPct !== null ? ` · no mês mais pesado, ${peakPct}% da renda` : ""}:
              </p>
              <ul className="flex flex-col gap-1">
                {rows.map((r) => (
                  <li key={r.month.getTime()} className="grid grid-cols-[3.5rem_1fr_auto] items-center gap-2 text-xs">
                    <span className="text-muted-foreground">{monthYear(r.month)}</span>
                    <span className="relative h-2 overflow-hidden rounded-full bg-muted">
                      <span className="absolute inset-y-0 left-0 rounded-full bg-primary/40" style={{ width: `${peak ? (r.after / peak) * 100 : 0}%` }} />
                      <span className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${peak ? (r.before / peak) * 100 : 0}%` }} />
                    </span>
                    <span className="tabular-nums">
                      {privacy ? "R$ •••" : formatBRL(r.after)}
                      {income > 0 && <span className="text-muted-foreground"> · {Math.round((r.after / income) * 100)}%</span>}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="flex items-center gap-3 text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1">
                  <span className="size-2 rounded-full bg-primary" /> já tem
                </span>
                <span className="flex items-center gap-1">
                  <span className="size-2 rounded-full bg-primary/40" /> com a compra nova
                </span>
              </p>
            </>
          )}
        </div>
      )}

      {sim && (
        <Field label="Para registrar, dê um nome" error={tried && !description.trim() ? "Escreva o que vai comprar" : undefined}>
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ex.: Geladeira" className={inputClass} />
        </Field>
      )}

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Fechar
        </Button>
        <Button type="button" disabled={!sim || !sim.fits} onClick={register} className="bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)]">
          Registrar compra
        </Button>
      </DialogFooter>
    </div>
  );
}
