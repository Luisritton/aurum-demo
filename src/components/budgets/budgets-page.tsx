"use client";

import * as React from "react";
import { Check, History, MoreHorizontal, Pencil, PiggyBank, Plus, RotateCcw, Sparkles, Target, Trash2, Trophy, X } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/cards/dialogs";
import { PanelSkeleton } from "@/components/home/panel";
import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { categoryById } from "@/lib/categories";
import { budgetLines, goalProgress, monthOverview, savingGoalOf, totalBudget, type BudgetLevel } from "@/lib/finance/calc";
import type { Goal } from "@/lib/finance/types";
import { useFinance } from "@/lib/finance/use-finance";
import { formatBRL, formatMonth } from "@/lib/format";
import { cn } from "@/lib/utils";
import { BudgetDialog, SuggestDialog, type BudgetTarget } from "./budget-dialogs";
import { ContributionDialog, GoalFormDialog } from "./goal-dialogs";

export const LEVEL_BAR: Record<BudgetLevel, string> = { sem: "bg-muted-foreground/30", ok: "bg-income", atencao: "bg-warning", estourou: "bg-expense" };
const LEVEL_TEXT: Record<BudgetLevel, string> = { sem: "", ok: "text-income", atencao: "text-warning", estourou: "text-expense" };
const monthShort = (d: Date) => d.toLocaleDateString("pt-BR", { month: "short", year: "numeric" }).replace(".", "").replace(" de ", "/");

function Bar({ pct, level, color }: { pct: number; level?: BudgetLevel; color?: string }) {
  return (
    <div className="h-2.5 overflow-hidden rounded-full bg-muted">
      <div className={cn("h-full rounded-full transition-[width] duration-700", level && LEVEL_BAR[level])} style={{ width: `${Math.min(100, pct)}%`, background: color }} />
    </div>
  );
}

/* ---------- Aba Orçamentos ---------- */

function BudgetsTab() {
  const f = useFinance()!;
  const { data, now, y, m } = f;
  const [editing, setEditing] = React.useState<BudgetTarget | null>(null);
  const [suggesting, setSuggesting] = React.useState(false);

  const lines = budgetLines(data, now, y, m);
  const total = totalBudget(data, now, y, m);
  const income = data.incomes.reduce((s, i) => s + i.amount, 0);
  const saving = savingGoalOf(data);
  const totalSuggestion = income > 0 ? Math.max(0, income - (saving ?? 0)) : undefined;
  const withLimit = lines.filter((l) => l.limit !== undefined).sort((a, b) => b.pct - a.pct);
  const without = lines.filter((l) => l.limit === undefined).sort((a, b) => b.spent - a.spent);
  const monthLabel = formatMonth(new Date(y, m, 1));

  return (
    <div className="flex flex-col gap-5">
      {/* Teto do mês */}
      <section className="relative overflow-hidden rounded-3xl border bg-card p-5 shadow-sm sm:p-6">
        <div className="pointer-events-none absolute -top-24 -right-20 size-64 rounded-full bg-gold-500/12 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-muted-foreground">Teto de gastos · {monthLabel}</p>
            {total.limit ? (
              <p className="mt-1">
                <Money value={total.spent} animate className="cn-font-heading text-3xl font-semibold" />
                <span className="text-sm text-muted-foreground"> de {formatBRL(total.limit)}</span>
              </p>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">
                Sem teto definido. Gasto do mês: <Money value={total.spent} className="font-semibold text-foreground" />
              </p>
            )}
          </div>
          <Button
            variant={total.limit ? "outline" : "default"}
            size="sm"
            className={cn("gap-1.5", !total.limit && "bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)]")}
            onClick={() =>
              setEditing({
                key: "total",
                title: "Teto de gastos do mês",
                description: "O máximo que você quer gastar no mês, somando todas as categorias.",
                current: total.limit,
                suggestion: totalSuggestion,
              })
            }
          >
            {total.limit ? <Pencil className="size-3.5" /> : <Plus className="size-3.5" />} {total.limit ? "Editar" : "Definir teto"}
          </Button>
        </div>
        {total.limit && (
          <div className="relative mt-4">
            <Bar pct={total.pct} level={total.level} />
            <p className={cn("mt-2 text-xs", LEVEL_TEXT[total.level])}>
              {total.remaining >= 0 ? (
                <>
                  {Math.round(total.pct)}% usado · restam {formatBRL(total.remaining)}
                  {total.perDay !== null && ` · dá para gastar ${formatBRL(total.perDay)} por dia`}
                </>
              ) : (
                <>Passou {formatBRL(-total.remaining)} do teto</>
              )}
            </p>
          </div>
        )}
        {!total.limit && totalSuggestion ? (
          <p className="relative mt-2 text-xs text-muted-foreground">Sugestão: {formatBRL(totalSuggestion)} (salário fixo{saving ? " − meta de economia" : ""}).</p>
        ) : null}
      </section>

      {/* Categorias */}
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="cn-font-heading text-lg font-semibold">Limites por categoria</h2>
          <p className="text-xs text-muted-foreground">Verde até 80%, amarelo de 80% a 100%, vermelho quando passa. Todos são opcionais.</p>
        </div>
        <Button variant="outline" size="sm" className="shrink-0 gap-1.5" onClick={() => setSuggesting(true)}>
          <Sparkles className="size-3.5" /> Sugerir limites
        </Button>
      </div>

      {withLimit.length > 0 && (
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {withLimit.map((l) => {
            const cat = categoryById(l.key);
            const Icon = cat.icon;
            return (
              <li key={l.key}>
                <button
                  type="button"
                  onClick={() => setEditing({ key: l.key, title: `Limite: ${cat.label}`, description: "Quanto você quer gastar por mês nesta categoria.", current: l.limit })}
                  className={cn("flex w-full flex-col gap-3 rounded-3xl border bg-card p-4 text-left shadow-sm transition-colors hover:border-primary/30", l.level === "estourou" && "border-expense/40")}
                >
                  <div className="flex items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl" style={{ background: `color-mix(in oklch, ${cat.color} 16%, transparent)`, color: cat.color }}>
                      <Icon className="size-[18px]" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold">{cat.label}</p>
                      <p className="text-xs text-muted-foreground">
                        <Money value={l.spent} className="font-medium text-foreground" /> de {formatBRL(l.limit!)}
                      </p>
                    </div>
                    <span className={cn("text-sm font-semibold", LEVEL_TEXT[l.level])}>{Math.round(l.pct)}%</span>
                  </div>
                  <Bar pct={l.pct} level={l.level} />
                  <p className={cn("text-xs", l.level === "estourou" ? "text-expense" : "text-muted-foreground")}>
                    {l.remaining >= 0 ? (
                      <>
                        Restam {formatBRL(l.remaining)}
                        {l.perDay !== null && ` · ${formatBRL(l.perDay)} por dia até o fim do mês`}
                      </>
                    ) : (
                      <>Passou {formatBRL(-l.remaining)} do limite</>
                    )}
                  </p>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {without.length > 0 && (
        <section className="rounded-3xl border bg-card/60 p-4">
          <p className="mb-2 text-xs font-medium text-muted-foreground">Sem limite</p>
          <ul className="flex flex-col">
            {without.map((l) => {
              const cat = categoryById(l.key);
              const Icon = cat.icon;
              return (
                <li key={l.key} className="flex items-center gap-3 border-b border-border/60 py-2.5 last:border-0">
                  <Icon className="size-4 shrink-0" style={{ color: cat.color }} />
                  <span className="flex-1 text-sm">{cat.label}</span>
                  <span className="text-xs text-muted-foreground">
                    gastou <Money value={l.spent} className="font-medium text-foreground" />
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="gap-1 text-primary"
                    onClick={() => setEditing({ key: l.key, title: `Limite: ${cat.label}`, description: "Quanto você quer gastar por mês nesta categoria." })}
                  >
                    <Plus className="size-3.5" /> Definir
                  </Button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <BudgetDialog target={editing} onClose={() => setEditing(null)} />
      <SuggestDialog open={suggesting} onClose={() => setSuggesting(false)} />
    </div>
  );
}

/* ---------- Aba Metas ---------- */

function GoalsTab() {
  const f = useFinance()!;
  const { data, actions, now } = f;
  const [form, setForm] = React.useState<{ open: boolean; goal?: Goal }>({ open: false });
  const [saving, setSaving] = React.useState<Goal | null>(null);
  const [removing, setRemoving] = React.useState<Goal | null>(null);
  const [editingSaving, setEditingSaving] = React.useState<BudgetTarget | null>(null);
  const [history, setHistory] = React.useState<string | null>(null);

  const savingGoal = savingGoalOf(data);
  const overview = monthOverview(data, now, now.getFullYear(), now.getMonth());
  const active = data.goals.filter((g) => !g.done);
  const done = data.goals.filter((g) => g.done);

  const renderGoal = (g: Goal) => {
    const p = goalProgress(data, g.id, now);
    const contributions = data.contributions.filter((c) => c.goalId === g.id);
    return (
      <li key={g.id} className={cn("flex flex-col gap-3 rounded-3xl border bg-card p-5 shadow-sm", p.late && "border-warning/40")}>
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl" style={{ background: `color-mix(in oklch, ${g.color} 18%, transparent)`, color: g.color }}>
            {g.done ? <Trophy className="size-[18px]" /> : <Target className="size-[18px]" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{g.name}</p>
            <p className="text-xs text-muted-foreground">
              {g.deadline ? `até ${monthShort(g.deadline)}` : "sem prazo"}
              {g.done && " · conquistada 🎉"}
            </p>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="ghost" size="icon-sm" className="rounded-full" aria-label={`Opções de ${g.name}`}>
                  <MoreHorizontal />
                </Button>
              }
            />
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onClick={() => setForm({ open: true, goal: g })}>
                <Pencil /> Editar
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setHistory(history === g.id ? null : g.id)}>
                <History /> {history === g.id ? "Esconder histórico" : "Ver histórico"}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  actions.updateGoal(g.id, { done: !g.done });
                  toast.success(g.done ? "Meta reaberta" : `Parabéns! ${g.name} conquistada 🎉`);
                }}
              >
                {g.done ? <RotateCcw /> : <Check />} {g.done ? "Reabrir" : "Marcar como conquistada"}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={() => setRemoving(g)}>
                <Trash2 /> Excluir
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div>
          <div className="mb-1.5 flex items-end justify-between gap-2">
            <Money value={p.saved} animate className="cn-font-heading text-2xl font-semibold" />
            <span className="text-xs text-muted-foreground">
              de {formatBRL(g.target)} · <span className="font-medium text-foreground">{Math.round(p.pct)}%</span>
            </span>
          </div>
          <Bar pct={p.pct} color={g.color} />
          {!g.done && (
            <p className={cn("mt-2 text-xs", p.late ? "text-warning" : "text-muted-foreground")}>
              {p.remaining <= 0
                ? "Você chegou lá! Marque como conquistada no menu."
                : p.late
                  ? `O prazo passou e faltam ${formatBRL(p.remaining)}. Que tal ajustar a data?`
                  : p.perMonth !== null
                    ? `Faltam ${formatBRL(p.remaining)} · guarde ${formatBRL(p.perMonth)} por mês para chegar no prazo`
                    : `Faltam ${formatBRL(p.remaining)}`}
            </p>
          )}
        </div>

        {!g.done && (
          <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setSaving(g)}>
            <PiggyBank className="size-4" /> Guardar dinheiro
          </Button>
        )}

        {history === g.id && (
          <ul className="flex flex-col border-t pt-2">
            {contributions.length === 0 && <li className="py-2 text-xs text-muted-foreground">Nenhum aporte ainda.</li>}
            {contributions.map((c) => (
              <li key={c.id} className="flex items-center gap-2 py-1.5 text-xs">
                <span className="text-muted-foreground">{c.date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" })}</span>
                <span className="min-w-0 flex-1 truncate">{c.note ?? (c.amount > 0 ? "Aporte" : "Retirada")}</span>
                <Money value={c.amount} signed className="font-medium" />
                <button type="button" onClick={() => actions.deleteContribution(c.id)} aria-label="Apagar aporte" className="text-muted-foreground hover:text-expense">
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </li>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Meta de economia mensal */}
      <section className="flex flex-col gap-3 rounded-3xl border bg-card p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
            <PiggyBank className="size-5" />
          </span>
          <div>
            <p className="text-sm font-semibold">Meta de economia mensal</p>
            {savingGoal ? (
              <p className="text-xs text-muted-foreground">
                Guardar <span className="font-medium text-foreground">{formatBRL(savingGoal)}</span> por mês ·{" "}
                {overview.forecast >= savingGoal ? (
                  <span className="text-income">no ritmo atual, você chega lá este mês</span>
                ) : (
                  <span className="text-warning">no ritmo atual, faltam {formatBRL(savingGoal - overview.forecast)} este mês</span>
                )}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">Sem meta mensal. Com ela, a previsão do fim do mês mostra se você vai chegar lá.</p>
            )}
          </div>
        </div>
        <Button
          size="sm"
          variant={savingGoal ? "outline" : "default"}
          className={cn("shrink-0 gap-1.5", !savingGoal && "bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)]")}
          onClick={() =>
            setEditingSaving({ key: "saving", title: "Meta de economia mensal", description: "Quanto você quer guardar por mês. Aparece na previsão do fim do mês.", current: savingGoal })
          }
        >
          {savingGoal ? <Pencil className="size-3.5" /> : <Plus className="size-3.5" />} {savingGoal ? "Editar" : "Definir meta"}
        </Button>
      </section>

      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="cn-font-heading text-lg font-semibold">Metas de economia</h2>
          <p className="text-xs text-muted-foreground">Para juntar dinheiro para algo específico.</p>
        </div>
        <Button onClick={() => setForm({ open: true })} className="h-9 shrink-0 gap-1.5 bg-gold-gradient px-3.5 font-semibold text-[oklch(0.22_0.03_70)]">
          <Plus className="size-4" /> Nova meta
        </Button>
      </div>

      {active.length === 0 ? (
        <button
          type="button"
          onClick={() => setForm({ open: true })}
          className="grid place-items-center gap-2 rounded-3xl border border-dashed p-12 text-sm text-muted-foreground hover:border-primary/40 hover:text-foreground"
        >
          <Target className="size-5" />
          Criar a primeira meta
          <span className="text-xs">Viagem, reserva de emergência, carro, curso…</span>
        </button>
      ) : (
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">{active.map(renderGoal)}</ul>
      )}

      {done.length > 0 && (
        <section className="flex flex-col gap-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
            <Trophy className="size-4 text-primary" /> Conquistadas ({done.length})
          </h3>
          <ul className="grid grid-cols-1 gap-3 opacity-80 lg:grid-cols-2">{done.map(renderGoal)}</ul>
        </section>
      )}

      <GoalFormDialog open={form.open} goal={form.goal} onClose={() => setForm({ open: false })} />
      <ContributionDialog goal={saving} onClose={() => setSaving(null)} />
      <BudgetDialog target={editingSaving} onClose={() => setEditingSaving(null)} />
      <ConfirmDialog
        open={!!removing}
        title={`Excluir ${removing?.name ?? ""}?`}
        description="A meta e todo o histórico de aportes dela serão apagados. Se você chegou lá, prefira marcar como conquistada."
        confirmLabel="Excluir"
        onConfirm={() => {
          if (removing) actions.deleteGoal(removing.id);
          toast.success("Meta excluída");
        }}
        onClose={() => setRemoving(null)}
      />
    </div>
  );
}

export function BudgetsPage() {
  const f = useFinance();
  const [tab, setTab] = React.useState<"orcamentos" | "metas">("orcamentos");
  if (!f) return <PanelSkeleton className="h-[40rem]" />;
  return (
    <div className="flex flex-col gap-5">
      <div className="grid w-full grid-cols-2 gap-1 rounded-2xl bg-muted p-1 sm:w-80">
        {(
          [
            ["orcamentos", "Orçamentos"],
            ["metas", "Metas"],
          ] as const
        ).map(([v, l]) => (
          <button key={v} type="button" onClick={() => setTab(v)} className={cn("rounded-xl py-2 text-sm font-medium text-muted-foreground", tab === v && "bg-card text-foreground shadow-sm")}>
            {l}
          </button>
        ))}
      </div>
      {tab === "orcamentos" ? <BudgetsTab /> : <GoalsTab />}
    </div>
  );
}
