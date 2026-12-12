"use client";

import * as React from "react";
import Link from "next/link";
import { Reorder, useDragControls } from "motion/react";
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowLeftRight,
  ChevronRight,
  GripVertical,
  MoreHorizontal,
  Pencil,
  Plus,
  Scale,
  SlidersHorizontal,
  Trash2,
  Undo2,
  Wallet,
} from "lucide-react";

import { CreditCardArt } from "@/components/home/credit-card-art";
import { Panel, PanelSkeleton } from "@/components/home/panel";
import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { activeAccounts, BILL_STATUS_LABEL, cardSummary, type CardSummary } from "@/lib/finance/calc";
import type { Account, CreditCard } from "@/lib/finance/types";
import { useFinance } from "@/lib/finance/use-finance";
import { cn } from "@/lib/utils";
import { openRefund } from "@/components/refunds/refund-dialog";
import { AccountFormSheet } from "./account-form-sheet";
import { AccountTile } from "./account-tile";
import { AdjustUsedDialog } from "./adjust-used-dialog";
import { CardFormSheet } from "./card-form-sheet";
import { IncomesSection } from "./incomes-section";
import { AdjustBalanceDialog, ConfirmDialog, TransferDialog } from "./dialogs";

const shortDate = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "");
const inDays = (n: number) => (n < 0 ? `há ${-n} dias` : n === 0 ? "hoje" : n === 1 ? "amanhã" : `em ${n} dias`);

export const STATUS_STYLE: Record<string, string> = {
  aberta: "bg-primary/12 text-primary",
  fechada: "bg-warning/15 text-warning",
  paga: "bg-income/15 text-income",
  parcial: "bg-warning/15 text-warning",
  vencida: "bg-expense/15 text-expense",
};

type Confirm = { title: string; description: React.ReactNode; confirmLabel: string; onConfirm: () => void } | null;

function RowMenu({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="icon-sm" className="rounded-full" aria-label={label}>
            <MoreHorizontal />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-52">
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function CardRow({ s, onEdit, onAdjust, onArchive, onDelete }: { s: CardSummary; onEdit: () => void; onAdjust: () => void; onArchive: () => void; onDelete: () => void }) {
  const controls = useDragControls();
  const { card } = s;
  const overdue = s.overdue.length > 0;

  return (
    <Reorder.Item
      value={card.id}
      dragListener={false}
      dragControls={controls}
      className="relative list-none"
      whileDrag={{ scale: 1.02, boxShadow: "0 20px 40px -20px rgba(0,0,0,0.5)", zIndex: 10 }}
    >
      <div className={cn("flex flex-col gap-4 rounded-3xl border bg-card p-4 shadow-sm sm:flex-row sm:items-center sm:p-5", overdue && "border-expense/40")}>
        <div className="flex items-center gap-2 sm:contents">
          <button
            type="button"
            onPointerDown={(e) => controls.start(e)}
            aria-label={`Arrastar para mudar a ordem de ${card.name}`}
            className="grid h-10 w-6 shrink-0 cursor-grab touch-none place-items-center rounded-md text-muted-foreground hover:bg-muted active:cursor-grabbing"
          >
            <GripVertical className="size-4" />
          </button>
          <Link href={`/cartoes/${card.id}`} className="block w-full max-w-[15rem] shrink-0 transition-transform hover:-translate-y-0.5 sm:w-52">
            <CreditCardArt card={card} />
          </Link>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <Link href={`/cartoes/${card.id}`} className="text-base font-semibold hover:underline">
                {card.name}
              </Link>
              <p className="text-xs text-muted-foreground">
                {card.brand}
                {card.last4 && ` · final ${card.last4}`} · fecha dia {card.closingDay} · vence dia {card.dueDay}
              </p>
            </div>
            <RowMenu label={`Opções de ${card.name}`}>
              <DropdownMenuItem onClick={onAdjust}>
                <SlidersHorizontal /> Ajustar valor usado
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onEdit}>
                <Pencil /> Editar
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onArchive}>
                <Archive /> Arquivar
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={onDelete}>
                <Trash2 /> Apagar
              </DropdownMenuItem>
            </RowMenu>
          </div>

          {overdue && (
            <p className="flex items-center gap-1.5 rounded-xl bg-expense/10 px-3 py-2 text-xs font-medium text-expense">
              <AlertTriangle className="size-3.5" /> {s.overdue.length === 1 ? "Uma fatura vencida" : `${s.overdue.length} faturas vencidas`} sem pagamento
            </p>
          )}

          <div>
            <div className="flex items-end justify-between gap-2 text-xs">
              <span className="text-muted-foreground">
                Livre <Money value={s.available} className="text-base font-semibold text-foreground" />
              </span>
              <span className="text-muted-foreground">
                usado <Money value={s.used} className="font-medium text-foreground" /> de <Money value={card.limit} className="font-medium text-foreground" />
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
              <div className={cn("h-full rounded-full transition-[width] duration-700", s.usedPct > 80 ? "bg-expense" : "bg-gold-gradient")} style={{ width: `${s.usedPct}%` }} />
            </div>
          </div>

          <Link
            href={`/cartoes/${card.id}`}
            className="group flex items-center justify-between gap-3 rounded-2xl border p-3 text-sm transition-colors hover:border-primary/40 hover:bg-accent/40"
          >
            <span className="min-w-0">
              <span className="text-xs text-muted-foreground">Próxima fatura · vence {shortDate(s.nextBill.due)} ({inDays(s.nextBill.daysToDue)})</span>
              <span className="mt-0.5 flex items-center gap-2">
                <Money value={s.nextBill.amount} className="font-semibold" />
                <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", STATUS_STYLE[s.nextBill.status])}>{BILL_STATUS_LABEL[s.nextBill.status]}</span>
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-0.5 text-xs font-medium text-primary">
              Ver faturas <ChevronRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>
        </div>
      </div>
    </Reorder.Item>
  );
}

const MOVEMENT_LABEL = { "bill-payment": "Pagamento de fatura", transfer: "Transferência", adjust: "Ajuste de saldo", "fixed-bill": "Conta fixa", split: "Dividir gastos", investment: "Investimentos" } as const;

export function CardsPage() {
  const f = useFinance();
  const [cardForm, setCardForm] = React.useState<{ open: boolean; card?: CreditCard }>({ open: false });
  const [accountForm, setAccountForm] = React.useState<{ open: boolean; account?: Account }>({ open: false });
  const [adjust, setAdjust] = React.useState<Account | null>(null);
  const [adjustUsed, setAdjustUsed] = React.useState<CreditCard | null>(null);
  const [transfer, setTransfer] = React.useState<{ open: boolean; fromId?: string }>({ open: false });
  const [confirm, setConfirm] = React.useState<Confirm>(null);
  const [showArchived, setShowArchived] = React.useState(false);

  if (!f) return <PanelSkeleton className="h-[40rem]" />;
  const { data, actions, now } = f;

  const cards = data.cards.filter((c) => !c.archived);
  const accounts = activeAccounts(data);
  const archived = [...data.cards.filter((c) => c.archived).map((c) => ({ kind: "card" as const, item: c })), ...data.accounts.filter((a) => a.archived).map((a) => ({ kind: "account" as const, item: a }))];
  const totalBalance = accounts.reduce((s, a) => s + a.balance, 0);
  const totalLimit = cards.reduce((s, c) => s + c.limit, 0);
  const summaries = cards.map((c) => cardSummary(data, c, now));
  const totalFree = summaries.reduce((s, x) => s + x.available, 0);

  const askDeleteCard = (c: CreditCard) => {
    const n = data.transactions.filter((t) => t.cardId === c.id).length;
    setConfirm({
      title: `Apagar ${c.name}?`,
      description: `O cartão e os ${n} gastos feitos nele serão apagados de vez, inclusive dos relatórios. Se quiser só tirar da tela e manter o histórico, use "Arquivar".`,
      confirmLabel: "Apagar cartão",
      onConfirm: () => actions.deleteCard(c.id),
    });
  };
  const askDeleteAccount = (a: Account) => {
    const payerOf = data.cards.filter((c) => c.payerAccountId === a.id).map((c) => c.name);
    setConfirm({
      title: `Apagar a conta ${a.name}?`,
      description: (
        <>
          A conta e as movimentações dela serão apagadas de vez.
          {payerOf.length > 0 && <> Ela paga a fatura de {payerOf.join(" e ")}: escolha outra conta no cadastro desses cartões.</>} Se quiser manter o histórico, use &quot;Arquivar&quot;.
        </>
      ),
      confirmLabel: "Apagar conta",
      onConfirm: () => actions.deleteAccount(a.id),
    });
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Resumo + ações */}
      <div className="flex flex-col gap-4 rounded-3xl border bg-card p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="grid grid-cols-2 gap-6 sm:flex sm:gap-10">
          <div>
            <p className="text-xs text-muted-foreground">Saldo nas contas</p>
            <Money value={totalBalance} animate className="cn-font-heading text-2xl font-semibold sm:text-3xl" />
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Limite livre nos cartões</p>
            <Money value={totalFree} animate className="cn-font-heading text-2xl font-semibold sm:text-3xl" />
            <p className="text-[11px] text-muted-foreground">
              de <Money value={totalLimit} /> no total
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setCardForm({ open: true })} className="h-9 gap-1.5 bg-gold-gradient px-3.5 font-semibold text-[oklch(0.22_0.03_70)]">
            <Plus className="size-4" /> Novo cartão
          </Button>
          <Button variant="outline" onClick={() => setAccountForm({ open: true })} className="h-9 gap-1.5 px-3.5">
            <Plus className="size-4" /> Nova conta
          </Button>
          <Button variant="outline" onClick={() => setTransfer({ open: true })} className="h-9 gap-1.5 px-3.5" disabled={accounts.length < 2}>
            <ArrowLeftRight className="size-4" /> Transferir
          </Button>
        </div>
      </div>

      {/* Cartões */}
      <section className="flex flex-col gap-3">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="cn-font-heading text-lg font-semibold">Cartões de crédito</h2>
            <p className="text-xs text-muted-foreground">Arraste pela alça (⋮⋮) para mudar a ordem. Ela vale também para a tela inicial.</p>
          </div>
        </div>
        {cards.length === 0 ? (
          <button
            type="button"
            onClick={() => setCardForm({ open: true })}
            className="grid place-items-center gap-2 rounded-3xl border border-dashed p-10 text-sm text-muted-foreground hover:border-primary/40 hover:text-foreground"
          >
            <Plus className="size-5" /> Cadastrar o primeiro cartão
          </button>
        ) : (
          <Reorder.Group axis="y" values={cards.map((c) => c.id)} onReorder={actions.reorderCards} className="flex flex-col gap-3">
            {summaries.map((s) => (
              <CardRow
                key={s.card.id}
                s={s}
                onEdit={() => setCardForm({ open: true, card: s.card })}
                onAdjust={() => setAdjustUsed(s.card)}
                onArchive={() => actions.setCardArchived(s.card.id, true)}
                onDelete={() => askDeleteCard(s.card)}
              />
            ))}
          </Reorder.Group>
        )}
      </section>

      {/* Contas */}
      <section className="flex flex-col gap-3">
        <div>
          <h2 className="cn-font-heading text-lg font-semibold">Contas</h2>
          <p className="text-xs text-muted-foreground">O saldo muda sozinho com os lançamentos. Se ficar diferente do banco, use &quot;Ajustar saldo&quot;.</p>
        </div>
        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
          {accounts.map((a) => (
            <AccountTile key={a.id} account={a}>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <button type="button" aria-label={`Opções de ${a.name}`} className="grid size-8 place-items-center rounded-full bg-black/10 hover:bg-black/20">
                      <MoreHorizontal className="size-4" />
                    </button>
                  }
                />
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuItem onClick={() => setAdjust(a)}>
                    <Scale /> Ajustar saldo
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => openRefund({ source: `account:${a.id}` })}>
                    <Undo2 /> Reembolso recebido
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setTransfer({ open: true, fromId: a.id })} disabled={accounts.length < 2}>
                    <ArrowLeftRight /> Transferir daqui
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setAccountForm({ open: true, account: a })}>
                    <Pencil /> Editar
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => actions.setAccountArchived(a.id, true)}>
                    <Archive /> Arquivar
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onClick={() => askDeleteAccount(a)}>
                    <Trash2 /> Apagar
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </AccountTile>
          ))}
          <button
            type="button"
            onClick={() => setAccountForm({ open: true })}
            className="grid min-h-32 place-items-center gap-1 rounded-2xl border border-dashed text-sm text-muted-foreground hover:border-primary/40 hover:text-foreground"
          >
            <span className="flex flex-col items-center gap-1">
              <Plus className="size-5" /> Nova conta
            </span>
          </button>
        </div>
      </section>

      {/* Entradas previstas (salário…) */}
      <IncomesSection />

      {/* Movimentações */}
      <Panel title="Movimentações recentes" subtitle="Pagamentos de fatura, transferências e ajustes de saldo">
        {data.movements.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Nenhuma movimentação ainda. Pague uma fatura, transfira ou ajuste um saldo e ela aparece aqui.
          </p>
        ) : (
          <ul className="flex flex-col">
            {data.movements.slice(0, 8).map((mv) => (
              <li key={mv.id} className="flex items-center gap-3 border-b border-border/60 py-2.5 last:border-0">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground">
                  {mv.type === "transfer" ? <ArrowLeftRight className="size-4" /> : mv.type === "adjust" ? <Scale className="size-4" /> : <Wallet className="size-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{mv.description}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {MOVEMENT_LABEL[mv.type]} · {data.accounts.find((a) => a.id === mv.accountId)?.name} ·{" "}
                    {mv.date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}
                  </p>
                </div>
                <Money value={mv.amount} signed className="text-sm font-semibold" />
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {/* Arquivados */}
      {archived.length > 0 && (
        <section className="rounded-3xl border bg-card/50 p-4 sm:p-5">
          <button type="button" onClick={() => setShowArchived((v) => !v)} className="flex w-full items-center justify-between text-sm font-medium">
            <span className="flex items-center gap-2">
              <Archive className="size-4 text-muted-foreground" /> Arquivados ({archived.length})
            </span>
            <ChevronRight className={cn("size-4 transition-transform", showArchived && "rotate-90")} />
          </button>
          {showArchived && (
            <ul className="mt-3 flex flex-col gap-2">
              {archived.map(({ kind, item }) => (
                <li key={item.id} className="flex items-center gap-3 rounded-2xl border p-3">
                  <span className="min-w-0 flex-1 text-sm">
                    {item.name} <span className="text-xs text-muted-foreground">· {kind === "card" ? "Cartão" : "Conta"}</span>
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1"
                    onClick={() => (kind === "card" ? actions.setCardArchived(item.id, false) : actions.setAccountArchived(item.id, false))}
                  >
                    <ArchiveRestore className="size-3.5" /> Restaurar
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Apagar ${item.name}`}
                    onClick={() => (kind === "card" ? askDeleteCard(item as CreditCard) : askDeleteAccount(item as Account))}
                  >
                    <Trash2 className="text-expense" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <CardFormSheet open={cardForm.open} card={cardForm.card} onOpenChange={(o) => setCardForm((s) => ({ ...s, open: o }))} />
      <AccountFormSheet open={accountForm.open} account={accountForm.account} onOpenChange={(o) => setAccountForm((s) => ({ ...s, open: o }))} />
      <AdjustBalanceDialog account={adjust} onClose={() => setAdjust(null)} />
      <AdjustUsedDialog card={adjustUsed} onClose={() => setAdjustUsed(null)} />
      <TransferDialog open={transfer.open} fromId={transfer.fromId} onClose={() => setTransfer({ open: false })} />
      <ConfirmDialog open={!!confirm} title={confirm?.title ?? ""} description={confirm?.description} confirmLabel={confirm?.confirmLabel ?? ""} onConfirm={() => confirm?.onConfirm()} onClose={() => setConfirm(null)} />
    </div>
  );
}
