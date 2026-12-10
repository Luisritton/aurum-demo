"use client";

import * as React from "react";
import { CreditCard, MoreHorizontal, Pause, Pencil, Play, Plus, Trash2, Undo2, Zap } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/cards/dialogs";
import { IncomesSection } from "@/components/cards/incomes-section";
import { PanelSkeleton } from "@/components/home/panel";
import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { categoryById } from "@/lib/categories";
import { fixedBillsMonth, type FixedBillMonth, type FixedBillStatus } from "@/lib/finance/calc";
import type { FixedBill } from "@/lib/finance/types";
import { useFinance } from "@/lib/finance/use-finance";
import { formatMonth } from "@/lib/format";
import { cn } from "@/lib/utils";
import { FixedBillFormDialog } from "./fixed-bill-form";
import { PayFixedBillDialog, type PayTarget } from "./pay-fixed-bill-dialog";

const STATUS: Record<FixedBillStatus, { label: string; cls: string }> = {
  paga: { label: "Paga", cls: "bg-income/15 text-income" },
  "a-vencer": { label: "A vencer", cls: "bg-muted text-muted-foreground" },
  hoje: { label: "Vence hoje", cls: "bg-warning/15 text-warning" },
  vencida: { label: "Vencida", cls: "bg-expense/15 text-expense" },
  pausada: { label: "Pausada", cls: "bg-muted text-muted-foreground" },
  encerrada: { label: "Encerrada", cls: "bg-muted text-muted-foreground" },
  "cartao-auto": { label: "Lança sozinha", cls: "bg-primary/12 text-primary" },
};

const dm = (d: Date) => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;

export function FixedBillsPage() {
  const f = useFinance();
  const [tab, setTab] = React.useState<"saidas" | "entradas">("saidas");
  const [form, setForm] = React.useState<{ open: boolean; bill?: FixedBill }>({ open: false });
  const [paying, setPaying] = React.useState<PayTarget | null>(null);
  const [removing, setRemoving] = React.useState<FixedBill | null>(null);

  if (!f) return <PanelSkeleton className="h-[40rem]" />;
  const { data, actions, now, y, m } = f;

  // Parcelamentos com outras pessoas ficam na tela de Parcelamentos.
  const rows = fixedBillsMonth(data, now, y, m).filter((r) => !r.bill.person);
  const counted = rows.filter((r) => !["pausada", "encerrada"].includes(r.status));
  const total = counted.reduce((s, r) => s + r.amount, 0);
  const paid = counted.filter((r) => r.status === "paga").reduce((s, r) => s + r.amount, 0);
  const toPay = counted.filter((r) => ["a-vencer", "hoje", "vencida"].includes(r.status)).reduce((s, r) => s + r.amount, 0);
  const order: FixedBillStatus[] = ["vencida", "hoje", "a-vencer", "cartao-auto", "paga", "pausada", "encerrada"];
  const sorted = [...rows].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || a.bill.dueDay - b.bill.dueDay);
  const monthLabel = formatMonth(new Date(y, m, 1));

  const payerName = (b: FixedBill) =>
    b.cardId ? `Cartão ${data.cards.find((c) => c.id === b.cardId)?.name ?? "removido"}` : `Conta ${data.accounts.find((a) => a.id === b.accountId)?.name ?? "removida"}`;

  const statusText = (r: FixedBillMonth) => {
    if (r.status === "paga" && r.paidTx) return `${r.bill.cardId ? "lançada" : "paga"} em ${dm(r.paidTx.date)}`;
    if (r.status === "vencida") return `venceu dia ${dm(r.due)}`;
    if (r.status === "hoje") return "vence hoje";
    if (r.status === "a-vencer") return r.daysLeft > 0 && r.daysLeft <= 31 ? `vence dia ${dm(r.due)} (em ${r.daysLeft} ${r.daysLeft === 1 ? "dia" : "dias"})` : `vence dia ${dm(r.due)}`;
    if (r.status === "cartao-auto") {
      if (r.daysLeft >= 0) return `entra sozinha na fatura dia ${dm(r.due)}`;
      // Cadastrada depois do vencimento deste mês: começa a lançar sozinha no mês seguinte.
      const next = formatMonth(new Date(r.due.getFullYear(), r.due.getMonth() + 1, 1)).split(" ")[0].toLowerCase();
      return `lança sozinha a partir de ${next} · se já foi cobrada este mês, use "Lançar agora"`;
    }
    if (r.status === "pausada") return "não conta enquanto estiver pausada";
    return r.bill.endDate ? `terminou em ${formatMonth(r.bill.endDate).toLowerCase()}` : "";
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="grid w-full grid-cols-2 gap-1 rounded-2xl bg-muted p-1 sm:w-80">
        {(
          [
            ["saidas", "Saídas fixas"],
            ["entradas", "Entradas fixas"],
          ] as const
        ).map(([v, l]) => (
          <button key={v} type="button" onClick={() => setTab(v)} className={cn("rounded-xl py-2 text-sm font-medium text-muted-foreground", tab === v && "bg-card text-foreground shadow-sm")}>
            {l}
          </button>
        ))}
      </div>

      {tab === "entradas" ? (
        <IncomesSection />
      ) : (
        <>
          {/* Resumo do mês */}
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              { label: `Total fixo · ${monthLabel}`, value: total, cls: "" },
              { label: "Já pago", value: paid, cls: "text-income" },
              { label: "Falta pagar", value: toPay, cls: toPay > 0 ? "text-expense" : "" },
            ].map((c) => (
              <div key={c.label} className="rounded-3xl border bg-card p-5 shadow-sm">
                <p className="text-xs text-muted-foreground">{c.label}</p>
                <Money value={c.value} animate className={cn("cn-font-heading mt-1 block text-2xl font-semibold", c.cls)} />
              </div>
            ))}
          </section>

          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="cn-font-heading text-lg font-semibold">Contas do mês</h2>
              <p className="text-xs text-muted-foreground">Vencidas primeiro. Contas de valor variável pedem o valor real ao pagar.</p>
            </div>
            <Button onClick={() => setForm({ open: true })} className="h-9 shrink-0 gap-1.5 bg-gold-gradient px-3.5 font-semibold text-[oklch(0.22_0.03_70)]">
              <Plus className="size-4" /> Nova conta fixa
            </Button>
          </div>

          {rows.length === 0 ? (
            <button
              type="button"
              onClick={() => setForm({ open: true })}
              className="grid place-items-center gap-2 rounded-3xl border border-dashed p-12 text-sm text-muted-foreground hover:border-primary/40 hover:text-foreground"
            >
              <Plus className="size-5" />
              Cadastrar a primeira conta fixa
              <span className="text-xs">Aluguel, luz, internet, celular, academia, assinaturas…</span>
            </button>
          ) : (
            <ul className="flex flex-col gap-2">
              {sorted.map((r) => {
                const cat = categoryById(r.bill.categoryId);
                const Icon = cat.icon;
                const dim = r.status === "pausada" || r.status === "encerrada";
                const canPay = ["a-vencer", "hoje", "vencida"].includes(r.status);
                return (
                  <li key={r.bill.id} className={cn("flex flex-col gap-3 rounded-3xl border bg-card p-4 shadow-sm sm:flex-row sm:items-center", r.status === "vencida" && "border-expense/40", dim && "opacity-60")}>
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="grid size-11 shrink-0 place-items-center rounded-2xl" style={{ background: `color-mix(in oklch, ${cat.color} 16%, transparent)`, color: cat.color }}>
                        <Icon className="size-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                          <span className="truncate">{r.bill.name}</span>
                          <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", STATUS[r.status].cls)}>
                            {r.status === "paga" && r.paidTx?.cardId ? "Lançada" : STATUS[r.status].label}
                          </span>
                          {r.bill.variable && <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">valor variável</span>}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {payerName(r.bill)} · {statusText(r)}
                          {r.bill.endDate && r.status !== "encerrada" && ` · até ${formatMonth(r.bill.endDate).toLowerCase()}`}
                        </p>
                      </div>
                      <div className="text-right">
                        <Money value={r.amount} className="block text-sm font-semibold" />
                        {r.bill.variable && r.status !== "paga" && <span className="text-[10px] text-muted-foreground">estimado</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 sm:shrink-0">
                      {canPay && (
                        <Button size="sm" className="flex-1 gap-1 bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)] sm:flex-none" onClick={() => setPaying({ bill: r.bill, due: r.due })}>
                          {r.bill.cardId ? <CreditCard className="size-3.5" /> : null}
                          {r.bill.cardId ? "Lançar" : "Marcar como paga"}
                        </Button>
                      )}
                      {r.status === "cartao-auto" && (
                        <Button size="sm" variant="outline" className="flex-1 gap-1 sm:flex-none" onClick={() => setPaying({ bill: r.bill, due: r.due })}>
                          <Zap className="size-3.5" /> Lançar agora
                        </Button>
                      )}
                      {r.status === "paga" && r.paidKey && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="flex-1 gap-1 text-muted-foreground sm:flex-none"
                          onClick={() => {
                            actions.undoFixedBill(r.paidKey!);
                            toast.success("Pagamento desfeito", { description: "O gasto foi apagado dos lançamentos." });
                          }}
                        >
                          <Undo2 className="size-3.5" /> Desfazer
                        </Button>
                      )}
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={
                            <Button variant="ghost" size="icon-sm" className="rounded-full" aria-label={`Opções de ${r.bill.name}`}>
                              <MoreHorizontal />
                            </Button>
                          }
                        />
                        <DropdownMenuContent align="end" className="w-44">
                          <DropdownMenuItem onClick={() => setForm({ open: true, bill: r.bill })}>
                            <Pencil /> Editar
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => {
                              actions.updateFixedBill(r.bill.id, { paused: !r.bill.paused });
                              toast.success(r.bill.paused ? `${r.bill.name} retomada` : `${r.bill.name} pausada`);
                            }}
                          >
                            {r.bill.paused ? <Play /> : <Pause />} {r.bill.paused ? "Retomar" : "Pausar"}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem variant="destructive" onClick={() => setRemoving(r.bill)}>
                            <Trash2 /> Excluir
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      <FixedBillFormDialog open={form.open} bill={form.bill} onClose={() => setForm({ open: false })} />
      <PayFixedBillDialog target={paying} onClose={() => setPaying(null)} />
      <ConfirmDialog
        open={!!removing}
        title={`Excluir ${removing?.name ?? ""}?`}
        description="A conta deixa de aparecer nos próximos meses. Os pagamentos já feitos continuam nos lançamentos."
        confirmLabel="Excluir"
        onConfirm={() => {
          if (removing) actions.deleteFixedBill(removing.id);
          toast.success("Conta fixa excluída");
        }}
        onClose={() => setRemoving(null)}
      />
    </div>
  );
}
