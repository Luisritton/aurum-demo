"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowDownLeft, Check, Plus, Search, Tags, Trash2, Undo2, X } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/cards/dialogs";
import { inputClass } from "@/components/cards/form-bits";
import { PanelSkeleton } from "@/components/home/panel";
import { Money } from "@/components/money";
import { openRefund } from "@/components/refunds/refund-dialog";
import { TransactionDialog } from "@/components/shell/quick-add";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAppState } from "@/lib/app-state";
import { CATEGORIES, categoryById, pickerCategories, type CategoryId } from "@/lib/categories";
import { monthSpending, refundedAmount } from "@/lib/finance/calc";
import type { Transaction } from "@/lib/finance/types";
import { isInBillTx, isNoBalanceTx } from "@/lib/finance/store";
import { useFinance } from "@/lib/finance/use-finance";
import { formatMonth } from "@/lib/format";
import { cn } from "@/lib/utils";

type Row = { key: string; tx: Transaction; date: Date; amount: number; n?: number; total?: number };
type Kind = "all" | "expense" | "income" | "refund";

const dayTitle = (d: Date, now: Date) => {
  const diff = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86_400_000);
  if (diff === 0) return "Hoje";
  if (diff === 1) return "Ontem";
  const s = d.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

const noopSubscribe = () => () => {};

export function TransactionsPage() {
  const f = useFinance();
  const router = useRouter();
  const { setQuickAddOpen } = useAppState();
  // Filtros vindos de outra tela (ex.: Relatórios → ?categoria=lazer ou ?busca=ifood).
  const search = React.useSyncExternalStore(noopSubscribe, () => window.location.search, () => "");
  const params = new URLSearchParams(search);
  const urlCategory = params.get("categoria");
  const [queryState, setQuery] = React.useState<string | null>(null);
  const [kind, setKind] = React.useState<Kind>("all");
  const [categoryState, setCategory] = React.useState<CategoryId | "all" | null>(null);
  const query = queryState ?? params.get("busca") ?? "";
  const category: CategoryId | "all" = categoryState ?? (CATEGORIES.some((c) => c.id === urlCategory) ? (urlCategory as CategoryId) : "all");
  const [source, setSource] = React.useState("all");
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [editing, setEditing] = React.useState<Transaction | null>(null);
  const [confirm, setConfirm] = React.useState<{ ids: string[] } | null>(null);

  if (!f) return <PanelSkeleton className="h-[40rem]" />;
  const { data, actions, now, y, m } = f;

  const sourceName = (t: Transaction) =>
    t.cardId ? `Cartão ${data.cards.find((c) => c.id === t.cardId)?.name ?? ""}` : data.accounts.find((a) => a.id === t.accountId)?.name ?? "Conta removida";

  // Gastos do mês (parcelas contam no mês de cada uma) + entradas do mês.
  const all: Row[] = [
    // Valor cheio (como saiu da conta/cartão); a parte de quem dividiu aparece na linha.
    ...monthSpending(data, y, m, { full: true }).map((e) => ({ key: `${e.tx.id}:${e.n ?? 1}`, tx: e.tx, date: e.date, amount: e.amount, n: e.n, total: e.total })),
    // Divisões que outra pessoa pagou: a sua parte é gasto seu (abre em Dividir gastos).
    ...monthSpending(data, y, m)
      .filter((e) => e.tx.id.startsWith("split:"))
      .map((e) => ({ key: e.tx.id, tx: e.tx, date: e.date, amount: e.amount })),
    ...data.transactions
      .filter((t) => (t.kind === "income" || t.kind === "refund") && t.date.getFullYear() === y && t.date.getMonth() === m)
      .map((t) => ({ key: t.id, tx: t, date: t.date, amount: t.amount })),
  ].sort((a, b) => b.date.getTime() - a.date.getTime());

  const income = all.filter((r) => r.tx.kind === "income").reduce((s, r) => s + r.amount, 0);
  // Gastos do mês: só a sua parte dos gastos divididos (igual à tela inicial).
  const expense = monthSpending(data, y, m).reduce((s, e) => s + e.amount, 0);
  const splitOf = (txId: string) => data.splits.find((x) => x.transactionId === txId && x.payerId === null);

  const q = query.trim().toLowerCase();
  const rows = all.filter(
    (r) =>
      (kind === "all" || r.tx.kind === kind) &&
      (category === "all" || (r.tx.kind !== "income" && r.tx.categoryId === category)) &&
      (source === "all" || (r.tx.cardId ? `card:${r.tx.cardId}` : `account:${r.tx.accountId}`) === source) &&
      (!q || r.tx.description.toLowerCase().includes(q) || categoryById(r.tx.categoryId).label.toLowerCase().includes(q)),
  );
  const filtered = rows.length !== all.length;
  const filteredTotal = rows.reduce((s, r) => s + (r.tx.kind === "expense" ? -r.amount : r.amount), 0);

  const groups: { day: string; date: Date; rows: Row[] }[] = [];
  for (const r of rows) {
    const day = r.date.toDateString();
    const g = groups.find((x) => x.day === day);
    if (g) g.rows.push(r);
    else groups.push({ day, date: r.date, rows: [r] });
  }

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const selectedIds = [...selected].filter((id) => data.transactions.some((t) => t.id === id));
  const allVisibleIds = [...new Set(rows.map((r) => r.tx.id))];
  const allChecked = allVisibleIds.length > 0 && allVisibleIds.every((id) => selected.has(id));

  const askDelete = (ids: string[]) => setConfirm({ ids });
  const doDelete = (ids: string[]) => {
    actions.deleteTransactions(ids);
    setSelected(new Set());
    setEditing(null);
    toast.success(ids.length === 1 ? "Lançamento apagado" : `${ids.length} lançamentos apagados`);
  };
  const recategorize = (cat: CategoryId) => {
    const ids = selectedIds.filter((id) => data.transactions.find((t) => t.id === id)?.kind === "expense");
    actions.setTransactionsCategory(ids, cat);
    setSelected(new Set());
    toast.success(`Categoria alterada para ${categoryById(cat).label}`, { description: `${ids.length} ${ids.length === 1 ? "lançamento" : "lançamentos"}` });
  };

  const confirmTx = confirm ? data.transactions.filter((t) => confirm.ids.includes(t.id)) : [];
  const hasInstallments = confirmTx.some((t) => (t.installments ?? 1) > 1);

  const sourceOptions = [
    ...data.cards.map((c) => ({ id: `card:${c.id}`, label: `Cartão ${c.name}` })),
    ...data.accounts.map((a) => ({ id: `account:${a.id}`, label: `Conta ${a.name}` })),
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* Resumo do mês */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          { label: "Entradas", value: income, tone: "text-income" },
          { label: "Gastos", value: -expense, tone: "text-expense" },
          { label: "Saldo do mês", value: income - expense, tone: income - expense >= 0 ? "text-income" : "text-expense" },
        ].map((c) => (
          <div key={c.label} className="rounded-3xl border bg-card p-5 shadow-sm">
            <p className="text-xs text-muted-foreground">
              {c.label} · {formatMonth(new Date(y, m, 1))}
            </p>
            <Money value={c.value} signed animate className={cn("cn-font-heading mt-1 block text-2xl font-semibold", c.tone)} />
          </div>
        ))}
      </section>

      {/* Filtros */}
      <section className="flex flex-col gap-2 rounded-3xl border bg-card p-3 shadow-sm lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por descrição ou categoria" aria-label="Buscar lançamentos" className={cn(inputClass, "pl-9")} />
        </div>
        <div className="grid grid-cols-4 gap-1 rounded-xl bg-muted p-1 lg:w-80">
          {(
            [
              ["all", "Todos"],
              ["expense", "Gastos"],
              ["income", "Entradas"],
              ["refund", "Reembolsos"],
            ] as const
          ).map(([v, l]) => (
            <button key={v} type="button" onClick={() => setKind(v)} className={cn("rounded-lg py-1.5 text-xs font-medium text-muted-foreground", kind === v && "bg-card text-foreground shadow-sm")}>
              {l}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 lg:flex">
          <select value={category} onChange={(e) => setCategory(e.target.value as CategoryId | "all")} aria-label="Filtrar por categoria" className={cn(inputClass, "lg:w-44")}>
            <option value="all">Todas as categorias</option>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <select value={source} onChange={(e) => setSource(e.target.value)} aria-label="Filtrar por cartão ou conta" className={cn(inputClass, "lg:w-48")}>
            <option value="all">Todos os cartões e contas</option>
            {sourceOptions.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <Button onClick={() => setQuickAddOpen(true)} className="h-10 gap-1.5 bg-gold-gradient px-4 font-semibold text-[oklch(0.22_0.03_70)]">
          <Plus className="size-4" /> Novo
        </Button>
      </section>

      {/* Lista */}
      {rows.length === 0 ? (
        <div className="grid place-items-center gap-3 rounded-3xl border border-dashed bg-card/50 p-12 text-center">
          <p className="font-medium">{filtered ? "Nenhum lançamento com esses filtros." : `Nenhum lançamento em ${formatMonth(new Date(y, m, 1)).toLowerCase()}.`}</p>
          {filtered ? (
            <Button
              variant="outline"
              onClick={() => {
                setQuery("");
                setKind("all");
                setCategory("all");
                setSource("all");
              }}
            >
              Limpar filtros
            </Button>
          ) : (
            <Button onClick={() => setQuickAddOpen(true)} className="gap-1.5 bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)]">
              <Plus className="size-4" /> Registrar o primeiro
            </Button>
          )}
        </div>
      ) : (
        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between px-1 text-xs text-muted-foreground">
            <label className="flex cursor-pointer items-center gap-2 select-none">
              <input
                type="checkbox"
                checked={allChecked}
                onChange={() => setSelected(allChecked ? new Set() : new Set(allVisibleIds))}
                className="size-4 accent-[var(--primary)]"
                aria-label="Selecionar todos"
              />
              Selecionar todos
            </label>
            <span>
              {rows.length} {rows.length === 1 ? "lançamento" : "lançamentos"}
              {filtered && (
                <>
                  {" "}· <Money value={filteredTotal} signed className="font-medium" />
                </>
              )}
            </span>
          </div>

          {groups.map((g) => {
            const daySpent = g.rows.filter((r) => r.tx.kind === "expense").reduce((s, r) => s + r.amount, 0);
            return (
              <div key={g.day} className="overflow-hidden rounded-3xl border bg-card shadow-sm">
                <div className="flex items-center justify-between border-b bg-muted/30 px-4 py-2.5 text-xs">
                  <span className="font-semibold">{dayTitle(g.date, now)}</span>
                  {daySpent > 0 && (
                    <span className="text-muted-foreground">
                      Gasto no dia: <Money value={daySpent} className="font-medium text-foreground" />
                    </span>
                  )}
                </div>
                <ul>
                  {g.rows.map((r) => {
                    const cat = categoryById(r.tx.categoryId);
                    const refund = r.tx.kind === "refund";
                    const Icon = r.tx.kind === "income" ? ArrowDownLeft : refund ? Undo2 : cat.icon;
                    const color = r.tx.kind === "expense" ? cat.color : "var(--income)";
                    const isSel = selected.has(r.tx.id);
                    const pseudo = r.tx.id.startsWith("split:");
                    const paidBy = pseudo ? data.splits.find((x) => `split:${x.id}` === r.tx.id)?.payerId : undefined;
                    return (
                      <li key={r.key} className={cn("flex items-center gap-3 border-b px-4 py-3 last:border-0 transition-colors", isSel && "bg-accent/40")}>
                        {pseudo ? (
                          <span className="size-4 shrink-0" />
                        ) : (
                          <input type="checkbox" checked={isSel} onChange={() => toggle(r.tx.id)} aria-label={`Selecionar ${r.tx.description}`} className="size-4 shrink-0 accent-[var(--primary)]" />
                        )}
                        <button type="button" onClick={() => (pseudo ? router.push("/dividir") : refund ? openRefund({ edit: r.tx }) : setEditing(r.tx))} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                          <span className="grid size-10 shrink-0 place-items-center rounded-xl" style={{ background: `color-mix(in oklch, ${color} 16%, transparent)`, color }}>
                            <Icon className="size-[18px]" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">
                              {refund && <span className="text-income">Reembolso · </span>}
                              {r.tx.description}
                              {r.total && <span className="font-normal text-muted-foreground"> · parcela {r.n}/{r.total}</span>}
                            </span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {r.tx.kind === "income" ? "Entrada" : refund && r.tx.categoryId === "anterior" ? "Compra antiga, fora do app" : refund && r.tx.cancelFrom ? `${cat.label} · parcelas canceladas` : cat.label} · {pseudo ? `${data.people.find((p) => p.id === paidBy)?.name ?? "Outra pessoa"} pagou, sua parte` : sourceName(r.tx)}
                              {isNoBalanceTx(data, r.tx.id) && " · já estava no saldo"}
                              {r.tx.kind === "expense" &&
                                (() => {
                                  const back = refundedAmount(data, r.tx.id);
                                  return back > 0 ? (
                                    <span className="text-income">
                                      {" "}· reembolsado <Money value={back} /> de <Money value={r.tx.amount} />
                                    </span>
                                  ) : null;
                                })()}
                              {isInBillTx(data, r.tx.id) && " · já estava na fatura"}
                              {(() => {
                                const sp = splitOf(r.tx.id);
                                if (!sp) return null;
                                const mine = sp.shares.find((x) => x.personId === null)?.amount ?? 0;
                                return mine > 0 ? (
                                  <>
                                    {" "}· dividido, sua parte <Money value={r.total ? mine / r.total : mine} />
                                  </>
                                ) : (
                                  " · de outra pessoa"
                                );
                              })()}
                              {r.total && (
                                <>
                                  {" "}· total <Money value={r.tx.amount} />
                                </>
                              )}
                            </span>
                          </span>
                          <Money value={r.tx.kind === "expense" ? -r.amount : r.amount} signed={r.tx.kind !== "expense"} className={cn("shrink-0 text-sm font-semibold", refund && "text-income")} />
                        </button>
                        {r.tx.kind === "expense" && !pseudo && (
                          <Button variant="ghost" size="icon-sm" aria-label={`Reembolsar ${r.tx.description}`} title="Reembolsar" className="text-muted-foreground" onClick={() => openRefund({ txId: r.tx.id })}>
                            <Undo2 className="size-3.5" />
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </section>
      )}

      {/* Barra de seleção */}
      {selectedIds.length > 0 && (
        <div className="fixed inset-x-3 bottom-24 z-40 mx-auto flex max-w-xl items-center gap-2 rounded-2xl border bg-popover/95 p-2 pl-4 shadow-2xl backdrop-blur-xl lg:bottom-6">
          <span className="flex items-center gap-1.5 text-sm font-medium">
            <Check className="size-4 text-primary" /> {selectedIds.length} {selectedIds.length === 1 ? "selecionado" : "selecionados"}
          </span>
          <div className="ml-auto flex gap-1">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button variant="outline" size="sm" className="gap-1.5">
                    <Tags className="size-4" /> Mudar categoria
                  </Button>
                }
              />
              <DropdownMenuContent align="end" side="top" className="w-52">
                {pickerCategories().map((c) => {
                  const Icon = c.icon;
                  return (
                    <DropdownMenuItem key={c.id} onClick={() => recategorize(c.id)}>
                      <Icon style={{ color: c.color }} /> {c.label}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button variant="outline" size="sm" className="gap-1.5 text-expense hover:text-expense" onClick={() => askDelete(selectedIds)}>
              <Trash2 className="size-4" /> Apagar
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label="Limpar seleção" onClick={() => setSelected(new Set())}>
              <X />
            </Button>
          </div>
        </div>
      )}

      <TransactionDialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)} tx={editing ?? undefined} onDelete={() => editing && askDelete([editing.id])} />
      <ConfirmDialog
        open={!!confirm}
        title={confirm && confirm.ids.length > 1 ? `Apagar ${confirm.ids.length} lançamentos?` : "Apagar este lançamento?"}
        description={
          <>
            Não dá para desfazer. Gastos e entradas em conta devolvem o valor ao saldo.
            {hasInstallments && " Compras parceladas são apagadas inteiras, com todas as parcelas."}
          </>
        }
        confirmLabel="Apagar"
        onConfirm={() => confirm && doDelete(confirm.ids)}
        onClose={() => setConfirm(null)}
      />
    </div>
  );
}
