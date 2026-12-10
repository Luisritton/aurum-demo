"use client";

import * as React from "react";
import { Calculator, MessageCircle, MoreHorizontal, Pencil, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/cards/dialogs";
import { Panel, PanelSkeleton } from "@/components/home/panel";
import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAppState } from "@/lib/app-state";
import { categoryById } from "@/lib/categories";
import { chargeMessage, groupSummary, myShareOf, personName, splitTotals } from "@/lib/finance/splits";
import type { Split } from "@/lib/finance/types";
import { useFinance } from "@/lib/finance/use-finance";
import { formatBRL } from "@/lib/format";
import { cn } from "@/lib/utils";
import { openCalculator } from "./calculator";
import { GroupDialog, PersonDialog, SettleDialog, SplitFormDialog, openCharge, type GroupTarget, type SettleTarget, type SplitFormTarget } from "./split-dialogs";

const dm = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

function Tile({ label, children, hint, tone }: { label: string; children: React.ReactNode; hint?: React.ReactNode; tone?: "good" | "bad" }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-3xl border bg-card p-4 shadow-sm">
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className={cn("cn-font-heading truncate text-xl font-semibold", tone === "good" && "text-income", tone === "bad" && "text-expense")}>{children}</div>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Avatar({ name, className }: { name: string; className?: string }) {
  return <span className={cn("grid size-9 shrink-0 place-items-center rounded-full bg-primary/12 text-sm font-semibold text-primary", className)}>{name.trim().charAt(0).toUpperCase() || "?"}</span>;
}

export function SplitsPage() {
  const f = useFinance();
  const { privacy } = useAppState();
  const [splitForm, setSplitForm] = React.useState<SplitFormTarget>(null);
  const [settle, setSettle] = React.useState<SettleTarget>(null);
  const [personId, setPersonId] = React.useState<string | null>(null);
  const [groupForm, setGroupForm] = React.useState<GroupTarget>(null);
  const [removing, setRemoving] = React.useState<Split | null>(null);

  // /dividir?calculadora abre a calculadora direto (atalho do app instalado).
  React.useEffect(() => {
    if (new URLSearchParams(window.location.search).has("calculadora")) openCalculator();
  }, []);

  if (!f) return <PanelSkeleton className="h-[40rem]" />;
  const { data, now, actions } = f;
  const totals = splitTotals(data, now);
  const people = totals.list;
  const recent = [...data.splits].sort((a, b) => b.date.getTime() - a.date.getTime()).slice(0, 12);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button variant="outline" size="sm" className="gap-1.5" onClick={() => openCalculator()}>
          <Calculator className="size-4" /> Calculadora
        </Button>
        <Button size="sm" className="gap-1.5 bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)]" onClick={() => setSplitForm({})}>
          <Plus className="size-4" /> Nova divisão
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Tile label="Te devem" tone={totals.toReceive > 0 ? "good" : undefined} hint={totals.future > 0 ? <>mais {privacy ? "R$ •••" : formatBRL(totals.future)} em parcelas a vencer</> : "a receber"}>
          <Money value={totals.toReceive} />
        </Tile>
        <Tile label="Você deve" tone={totals.toPay > 0 ? "bad" : undefined} hint="entra no disponível do mês">
          <Money value={totals.toPay} />
        </Tile>
        <div className="col-span-2 lg:col-span-1">
          <Tile label="Saldo" hint={totals.toReceive - totals.toPay >= 0 ? "a seu favor" : "contra você"}>
            <Money value={totals.toReceive - totals.toPay} signed />
          </Tile>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Panel title="Pessoas" subtitle="Toque numa pessoa para ver o histórico">
          {people.length === 0 ? (
            <p className="text-sm text-muted-foreground">Ninguém ainda. Registre uma divisão (aqui ou no &quot;+&quot;) e as pessoas aparecem aqui.</p>
          ) : (
            <ul className="flex flex-col divide-y">
              {people.map((b) => {
                const owes = b.balance > 0.004;
                const iOwe = b.balance < -0.004;
                const days = b.openSince ? Math.floor((now.getTime() - b.openSince.getTime()) / 86_400_000) : 0;
                return (
                  <li key={b.person.id} className="flex items-center gap-3 py-3">
                    <button type="button" onClick={() => setPersonId(b.person.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                      <Avatar name={b.person.name} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{b.person.name}</span>
                        <span className={cn("block text-xs", owes ? "text-income" : iOwe ? "text-expense" : "text-muted-foreground")}>
                          {owes ? (
                            <>
                              te deve <Money value={b.balance} className="font-semibold" />
                              {days >= 15 && <span className="text-muted-foreground"> · há {days} dias</span>}
                            </>
                          ) : iOwe ? (
                            <>
                              você deve <Money value={-b.balance} className="font-semibold" />
                            </>
                          ) : (
                            "quites"
                          )}
                          {b.future > 0 && <span className="text-muted-foreground"> · +{privacy ? "R$ •••" : formatBRL(b.future)} a vencer</span>}
                        </span>
                      </span>
                    </button>
                    {owes && (
                      <Button size="icon-sm" variant="ghost" aria-label={`Cobrar ${b.person.name} pelo WhatsApp`} onClick={() => openCharge(chargeMessage(data, now, b, formatBRL))}>
                        <MessageCircle className="size-4" />
                      </Button>
                    )}
                    {(owes || iOwe) && (
                      <Button size="sm" variant="outline" className="h-7" onClick={() => setSettle({ personId: b.person.id, direction: owes ? "in" : "out" })}>
                        {owes ? "Recebi" : "Paguei"}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel
          title="Grupos"
          subtitle="Viagens, casa, turma"
          action={
            <Button variant="ghost" size="sm" className="gap-1 text-primary" onClick={() => setGroupForm({})}>
              <Plus className="size-4" /> Novo
            </Button>
          }
        >
          {data.splitGroups.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum grupo. Crie um para juntar as divisões de uma viagem ou da casa.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {data.splitGroups.map((g) => {
                const sum = groupSummary(data, g);
                return (
                  <li key={g.id} className="rounded-2xl border p-3">
                    <div className="flex items-start gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted">
                        <Users className="size-4.5 text-muted-foreground" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{g.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {sum.splits.length} {sum.splits.length === 1 ? "divisão" : "divisões"} · total <Money value={sum.total} /> · sua parte <Money value={sum.mine} />
                        </p>
                      </div>
                      <Button size="sm" variant="ghost" className="h-7 gap-1 text-primary" onClick={() => setSplitForm({ groupId: g.id })}>
                        <Plus className="size-3.5" /> Divisão
                      </Button>
                      <Button size="icon-sm" variant="ghost" aria-label="Editar grupo" onClick={() => setGroupForm({ group: g })}>
                        <Pencil className="size-3.5" />
                      </Button>
                    </div>
                    {sum.splits.length > 0 && (
                      <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 border-t pt-2.5 text-xs">
                        {sum.members.map((mb) => (
                          <li key={mb.personId ?? "eu"} className="text-muted-foreground">
                            {mb.name}:{" "}
                            <span className={cn("font-medium", mb.net > 0.004 ? "text-income" : mb.net < -0.004 ? "text-expense" : "text-foreground")}>
                              {Math.abs(mb.net) < 0.005 ? "quite" : mb.net > 0 ? <>recebe <Money value={mb.net} /></> : <>paga <Money value={-mb.net} /></>}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {data.splitGroups.length > 0 && <p className="mt-2 text-[11px] text-muted-foreground">Dentro do grupo, sem contar os acertos já feitos.</p>}
        </Panel>
      </div>

      <Panel title="Divisões recentes">
        {recent.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma divisão ainda.</p>
        ) : (
          <ul className="grid grid-cols-1 gap-x-6 lg:grid-cols-2">
            {recent.map((s) => {
              const cat = categoryById(s.categoryId);
              const Icon = cat.icon;
              const mine = myShareOf(s);
              const others = s.shares.filter((x) => x.personId !== null && x.personId !== s.payerId).map((x) => personName(data, x.personId));
              const group = data.splitGroups.find((g) => g.id === s.groupId);
              return (
                <li key={s.id} className="flex items-center gap-3 border-b py-3 last:border-0">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl" style={{ background: `color-mix(in oklch, ${cat.color} 16%, transparent)`, color: cat.color }}>
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{s.description}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {dm(s.date)} · {s.payerId === null ? "você pagou" : `${personName(data, s.payerId)} pagou`}
                      {others.length > 0 && ` · com ${others.join(", ")}`}
                      {group && ` · ${group.name}`}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end">
                    <Money value={s.total} className="text-sm font-medium" />
                    <span className="text-[11px] text-muted-foreground">sua parte {privacy ? "R$ •••" : formatBRL(mine)}</span>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Mais opções" className="shrink-0" />}>
                      <MoreHorizontal className="size-4" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-44">
                      <DropdownMenuItem onClick={() => setSplitForm({ split: s })}>
                        <Pencil className="size-4" /> Editar
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onClick={() => setRemoving(s)}>
                        <Trash2 className="size-4" /> Apagar divisão
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <SplitFormDialog target={splitForm} onClose={() => setSplitForm(null)} />
      <SettleDialog target={settle} onClose={() => setSettle(null)} />
      <PersonDialog
        personId={personId}
        onClose={() => setPersonId(null)}
        onSettle={(dir) => {
          const id = personId!;
          setPersonId(null);
          setSettle({ personId: id, direction: dir });
        }}
        onEditSplit={(s) => {
          setPersonId(null);
          setSplitForm({ split: s });
        }}
      />
      <GroupDialog target={groupForm} onClose={() => setGroupForm(null)} />
      <ConfirmDialog
        open={!!removing}
        title="Apagar divisão?"
        description={removing?.transactionId ? "A divisão sai, mas o gasto continua em Lançamentos (e volta a contar inteiro como seu)." : "A divisão sai dos saldos das pessoas."}
        confirmLabel="Apagar"
        onConfirm={() => {
          if (!removing) return;
          actions.deleteSplit(removing.id);
          toast.success("Divisão apagada");
        }}
        onClose={() => setRemoving(null)}
      />
    </div>
  );
}
