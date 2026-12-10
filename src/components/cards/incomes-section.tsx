"use client";

import * as React from "react";
import { ArrowDownLeft, Check, MoreHorizontal, Pencil, Plus, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";

import { ReceiveIncomeDialog } from "@/components/home/receive-income-dialog";
import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { dateIn, daysUntil, incomeReceivedKey, type Upcoming } from "@/lib/finance/calc";
import type { ExpectedIncome } from "@/lib/finance/types";
import { useFinance } from "@/lib/finance/use-finance";
import { formatMonth } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from "./dialogs";
import { IncomeFormDialog } from "./income-form";

/** Entradas previstas (salário etc.): cadastro, edição e o status do mês atual. */
export function IncomesSection() {
  const f = useFinance()!;
  const { data, actions, now } = f;
  const [form, setForm] = React.useState<{ open: boolean; income?: ExpectedIncome }>({ open: false });
  const [receiving, setReceiving] = React.useState<Upcoming | null>(null);
  const [removing, setRemoving] = React.useState<ExpectedIncome | null>(null);

  const y = now.getFullYear();
  const m = now.getMonth();
  const monthName = formatMonth(new Date(y, m, 1)).split(" ")[0];
  const accName = (id: string) => data.accounts.find((a) => a.id === id)?.name ?? "—";

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="cn-font-heading text-lg font-semibold">Entradas previstas</h2>
          <p className="text-xs text-muted-foreground">Salário e o que cai todo mês. Confirme com &quot;Recebi&quot; quando o dinheiro entrar.</p>
        </div>
        <Button variant="outline" size="sm" className="shrink-0 gap-1.5" onClick={() => setForm({ open: true })}>
          <Plus className="size-4" /> Nova entrada
        </Button>
      </div>

      {data.incomes.length === 0 ? (
        <button
          type="button"
          onClick={() => setForm({ open: true })}
          className="grid place-items-center gap-1 rounded-2xl border border-dashed p-8 text-sm text-muted-foreground hover:border-primary/40 hover:text-foreground"
        >
          <Plus className="size-5" /> Cadastrar o salário
        </button>
      ) : (
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {data.incomes.map((inc) => {
            const due = dateIn(y, m, inc.day);
            const key = incomeReceivedKey(data, inc.id, y, m);
            const txId = key?.split(":").pop();
            const tx = txId ? data.transactions.find((t) => t.id === txId) : undefined;
            const inBalance = key?.includes(":nobal:");
            const days = daysUntil(now, due);
            const item: Upcoming = {
              key: `income:${inc.id}:${y}-${m}`,
              date: due,
              daysLeft: days,
              label: inc.name,
              detail: "Entrada prevista",
              amount: inc.amount,
              kind: "income",
              paid: false,
              accountId: inc.accountId,
              accountName: accName(inc.accountId),
              incomeId: inc.id,
            };
            return (
              <li key={inc.id} className="flex flex-col gap-3 rounded-3xl border bg-card p-4 shadow-sm">
                <div className="flex items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-income/15 text-income">
                    <ArrowDownLeft className="size-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{inc.name}</p>
                    <p className="text-xs text-muted-foreground">
                      <Money value={inc.amount} /> fixo · todo dia {inc.day} · {accName(inc.accountId)}
                    </p>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button variant="ghost" size="icon-sm" className="rounded-full" aria-label={`Opções de ${inc.name}`}>
                          <MoreHorizontal />
                        </Button>
                      }
                    />
                    <DropdownMenuContent align="end" className="w-44">
                      <DropdownMenuItem onClick={() => setForm({ open: true, income: inc })}>
                        <Pencil /> Editar
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onClick={() => setRemoving(inc)}>
                        <Trash2 /> Remover
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                <div className={cn("flex items-center justify-between gap-3 rounded-2xl border px-3 py-2.5", key ? "border-income/30 bg-income/8" : "bg-muted/30")}>
                  <div className="min-w-0 text-xs">
                    <p className="font-medium">
                      {monthName}: {key ? <span className="text-income">✓ recebido</span> : <span className="text-muted-foreground">aguardando</span>}
                    </p>
                    <p className="text-muted-foreground">
                      {key && tx ? (
                        <>
                          <Money value={tx.amount} /> em {tx.date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}
                          {inBalance && " · já estava no saldo"}
                        </>
                      ) : days > 0 ? (
                        `previsto para dia ${inc.day} (em ${days} ${days === 1 ? "dia" : "dias"})`
                      ) : days === 0 ? (
                        "previsto para hoje"
                      ) : (
                        `previsto para dia ${inc.day}`
                      )}
                    </p>
                  </div>
                  {key ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="shrink-0 gap-1 text-muted-foreground"
                      onClick={() => {
                        actions.undoReceiveIncome(key);
                        toast.success("Recebimento desfeito", { description: inBalance ? "O saldo não muda (o valor já estava nele)." : "O valor saiu do saldo." });
                      }}
                    >
                      <Undo2 className="size-3.5" /> Desfazer
                    </Button>
                  ) : (
                    <Button size="sm" className="shrink-0 gap-1 bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)]" onClick={() => setReceiving(item)}>
                      <Check className="size-3.5" /> Recebi
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <IncomeFormDialog open={form.open} income={form.income} onClose={() => setForm({ open: false })} />
      <ReceiveIncomeDialog item={receiving} onClose={() => setReceiving(null)} />
      <ConfirmDialog
        open={!!removing}
        title={`Remover ${removing?.name ?? ""}?`}
        description="A entrada deixa de ser prevista nos próximos meses. Os recebimentos já registrados continuam nos lançamentos."
        confirmLabel="Remover"
        onConfirm={() => {
          if (removing) actions.deleteIncome(removing.id);
          toast.success("Entrada removida");
        }}
        onClose={() => setRemoving(null)}
      />
    </section>
  );
}
