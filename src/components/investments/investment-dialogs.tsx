"use client";

import * as React from "react";
import { Undo2 } from "lucide-react";
import { toast } from "sonner";

import { Field, MoneyField, inputClass } from "@/components/cards/form-bits";
import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { activeAccounts } from "@/lib/finance/calc";
import { INVESTMENT_TYPES, type InvestmentRow } from "@/lib/finance/investing";
import type { Investment, InvestmentType } from "@/lib/finance/types";
import { useFinance } from "@/lib/finance/use-finance";
import { formatBRL, parseBRL, toInputBRL } from "@/lib/format";
import { cn } from "@/lib/utils";

const toInputDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fromInputDate = (s: string, now: Date) => {
  const [y, m, d] = s.split("-").map(Number);
  return toInputDate(now) === s ? now : new Date(y, m - 1, d, 12);
};

function InBalance({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm select-none">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" />
      <span>
        Já está no saldo da conta (só para registrar)
        <span className="block text-[11px] text-muted-foreground">Marque se o saldo que você informou no app já tem esse dinheiro descontado (ou somado). O saldo não muda.</span>
      </span>
    </label>
  );
}

/* ---------- Novo / editar investimento ---------- */

export type InvestmentFormTarget = { inv?: Investment } | null;

function InvestmentForm({ target, onDone }: { target: NonNullable<InvestmentFormTarget>; onDone: () => void }) {
  const f = useFinance()!;
  const inv = target.inv;
  const accounts = activeAccounts(f.data);
  const [name, setName] = React.useState(inv?.name ?? "");
  const [type, setType] = React.useState<InvestmentType>(inv?.type ?? "renda_fixa");
  const [institution, setInstitution] = React.useState(inv?.institution ?? "");
  const [cdiPct, setCdiPct] = React.useState(inv?.cdiPct ? String(inv.cdiPct).replace(".", ",") : "");
  const [liquidity, setLiquidity] = React.useState(inv?.liquidity ?? false);
  const [maturity, setMaturity] = React.useState(inv?.maturity ? toInputDate(inv.maturity) : "");
  const [goalId, setGoalId] = React.useState(inv?.goalId ?? "");
  // Só no cadastro: quanto já tem aplicado.
  const [initial, setInitial] = React.useState("");
  const [fromAccount, setFromAccount] = React.useState(false);
  const [accountId, setAccountId] = React.useState(accounts[0]?.id ?? "");
  const [tried, setTried] = React.useState(false);
  const pct = parseBRL(cdiPct);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!name.trim()) return;
    const values = {
      id: inv?.id,
      name: name.trim(),
      type,
      institution: institution.trim() || undefined,
      cdiPct: type === "renda_fixa" && pct && pct > 0 ? pct : undefined,
      liquidity,
      maturity: maturity ? fromInputDate(maturity, f.now) : undefined,
      goalId: goalId || undefined,
      closed: inv?.closed,
      createdAt: inv?.createdAt,
    };
    const id = f.actions.saveInvestment(values);
    const amount = parseBRL(initial) ?? 0;
    if (!inv && amount > 0) {
      // Já aplicado antes do app: entra como "quanto vale hoje"; tirado de uma conta agora: aporte.
      if (fromAccount) f.actions.investEvent({ investmentId: id, date: f.now, kind: "aporte", amount, accountId });
      else f.actions.investEvent({ investmentId: id, date: f.now, kind: "aporte", amount });
    }
    toast.success(inv ? "Investimento atualizado" : "Investimento cadastrado");
    onDone();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{inv ? "Editar investimento" : "Novo investimento"}</DialogTitle>
        <DialogDescription>Valores brutos, como aparecem no banco (sem descontar imposto).</DialogDescription>
      </DialogHeader>
      <Field label="Nome" error={tried && !name.trim() ? "Dê um nome (ex.: CDB Inter 110% CDI)" : undefined}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: CDB Inter, Tesouro Selic 2029" className={inputClass} autoFocus />
      </Field>
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Tipo</span>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {INVESTMENT_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setType(t.id);
                if (t.id === "poupanca") setLiquidity(true);
              }}
              aria-pressed={type === t.id}
              className={cn("rounded-xl border px-2 py-2 text-xs font-medium transition-colors", type === t.id ? "border-primary/50 bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted")}
            >
              {t.label}
            </button>
          ))}
        </div>
        <span className="text-[11px] text-muted-foreground">{INVESTMENT_TYPES.find((t) => t.id === type)?.hint}</span>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Onde está (banco ou corretora)">
          <input value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="Ex.: Nubank, XP" className={inputClass} />
        </Field>
        <Field label="Vencimento (opcional)">
          <input type="date" value={maturity} onChange={(e) => setMaturity(e.target.value)} className={inputClass} />
        </Field>
      </div>
      {type === "renda_fixa" && (
        <Field label="Rende quanto do CDI? (opcional)" hint="Pós-fixado (ex.: 110% do CDI): o app estima o rendimento sozinho. Prefixado ou IPCA+: deixe vazio e atualize o valor quando quiser.">
          <div className="relative w-40">
            <input inputMode="decimal" value={cdiPct} onChange={(e) => setCdiPct(e.target.value)} placeholder="100" className={cn(inputClass, "pr-14")} aria-label="Porcentagem do CDI" />
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">% CDI</span>
          </div>
        </Field>
      )}
      {type === "poupanca" && <p className="-mt-2 text-[11px] text-muted-foreground">A poupança é estimada em 0,5% ao mês (a TR, que costuma ser pequena, fica de fora).</p>}
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm select-none">
        <input type="checkbox" checked={liquidity} onChange={(e) => setLiquidity(e.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" />
        <span>
          Posso resgatar a qualquer dia
          <span className="block text-[11px] text-muted-foreground">Liquidez diária: conta como reserva de emergência no Plano do seu dinheiro.</span>
        </span>
      </label>
      {f.data.goals.length > 0 && (
        <Field label="Ligar a uma meta (opcional)" hint="Cada aporte também conta na meta.">
          <select value={goalId} onChange={(e) => setGoalId(e.target.value)} className={inputClass}>
            <option value="">Nenhuma</option>
            {f.data.goals
              .filter((g) => !g.done || g.id === goalId)
              .map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
          </select>
        </Field>
      )}
      {!inv && (
        <div className="flex flex-col gap-3 rounded-2xl bg-muted/40 p-3">
          <Field label="Quanto tem aplicado hoje (opcional)">
            <MoneyField value={initial} onChange={setInitial} ariaLabel="Valor aplicado" />
          </Field>
          <label className="flex cursor-pointer items-start gap-3 text-sm select-none">
            <input type="checkbox" checked={fromAccount} onChange={(e) => setFromAccount(e.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" />
            <span className="flex-1">
              Estou aplicando agora (sai de uma conta)
              <span className="block text-[11px] text-muted-foreground">Desmarcado: já estava aplicado antes, o saldo das contas não muda.</span>
              {fromAccount && (
                <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className={cn(inputClass, "mt-2")}>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      Conta {a.name}
                    </option>
                  ))}
                </select>
              )}
            </span>
          </label>
        </div>
      )}
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" className="bg-gold-gradient px-5 font-semibold text-[oklch(0.22_0.03_70)]">
          Salvar
        </Button>
      </DialogFooter>
    </form>
  );
}

export function InvestmentFormDialog({ target, onClose }: { target: InvestmentFormTarget; onClose: () => void }) {
  const ready = !!useFinance();
  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">{target && ready && <InvestmentForm key={target.inv?.id ?? "new"} target={target} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

/* ---------- Aportar / resgatar / atualizar valor ---------- */

export type EventTarget = { row: InvestmentRow; kind: "aporte" | "resgate" | "valor" } | null;

function EventForm({ target, onDone }: { target: NonNullable<EventTarget>; onDone: () => void }) {
  const f = useFinance()!;
  const { row, kind } = target;
  const accounts = activeAccounts(f.data);
  const [amount, setAmount] = React.useState(kind === "valor" ? toInputBRL(row.value) : "");
  const [all, setAll] = React.useState(false);
  const [accountId, setAccountId] = React.useState(accounts[0]?.id ?? "");
  const [date, setDate] = React.useState(toInputDate(f.now));
  const [inBalance, setInBalance] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const n = all ? row.value : parseBRL(amount);

  const titles = { aporte: "Aportar", resgate: "Resgatar", valor: "Atualizar valor" };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (n === null || n === undefined || n < 0 || (kind !== "valor" && n <= 0)) return setError("Informe o valor.");
    if (kind === "resgate" && n > row.value + 0.01) return setError(`O máximo é ${formatBRL(row.value)}.`);
    const close = kind === "resgate" && (all || Math.abs(n - row.value) < 0.01);
    const id = f.actions.investEvent(
      { investmentId: row.inv.id, date: fromInputDate(date, f.now), kind, amount: n, accountId: kind === "valor" ? undefined : accountId, inBalance: kind === "valor" ? undefined : inBalance },
      { close },
    );
    toast.success(kind === "aporte" ? "Aporte registrado" : kind === "resgate" ? (close ? "Resgate total: investimento encerrado" : "Resgate registrado") : "Valor atualizado", {
      description: kind === "valor" ? `${row.inv.name} vale ${formatBRL(n)}.` : inBalance ? `${formatBRL(n)} · já estava no saldo` : `${formatBRL(n)} ${kind === "aporte" ? "saiu da" : "entrou na"} conta.`,
      action: { label: "Desfazer", onClick: () => f.actions.undoInvestEvent(id) },
    });
    onDone();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>
          {titles[kind]}: {row.inv.name}
        </DialogTitle>
        <DialogDescription>
          {kind === "valor"
            ? "Veja no app do banco quanto está valendo hoje (valor bruto) e digite aqui."
            : kind === "aporte"
              ? "O dinheiro sai da conta, mas não conta como gasto."
              : `Vale hoje ${formatBRL(row.value)}. O dinheiro entra na conta, mas não conta como renda.`}
        </DialogDescription>
      </DialogHeader>
      <Field label={kind === "valor" ? "Quanto vale hoje" : "Valor"}>
        {all ? <span className={cn(inputClass, "flex items-center bg-muted/40")}>{formatBRL(row.value)}</span> : <MoneyField value={amount} onChange={setAmount} autoFocus ariaLabel="Valor" />}
      </Field>
      {kind === "resgate" && (
        <label className="flex cursor-pointer items-center gap-3 text-sm select-none">
          <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} className="size-4 accent-[var(--primary)]" />
          Resgatar tudo (encerra o investimento)
        </label>
      )}
      <div className="grid grid-cols-2 gap-3">
        {kind !== "valor" && (
          <Field label={kind === "aporte" ? "Saiu da conta" : "Caiu na conta"}>
            <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className={inputClass}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Data">
          <input type="date" value={date} max={toInputDate(f.now)} onChange={(e) => setDate(e.target.value)} className={inputClass} />
        </Field>
      </div>
      {kind !== "valor" && <InBalance checked={inBalance} onChange={setInBalance} />}
      {error && <p className="rounded-xl bg-expense/10 px-3 py-2 text-sm text-expense">{error}</p>}
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" className="bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)]">
          {titles[kind]}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function EventDialog({ target, onClose }: { target: EventTarget; onClose: () => void }) {
  const ready = !!useFinance();
  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">{target && ready && <EventForm key={target.row.inv.id + target.kind} target={target} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

/* ---------- Histórico ---------- */

export function HistoryDialog({ row, onClose }: { row: InvestmentRow | null; onClose: () => void }) {
  const f = useFinance();
  const label = { aporte: "Aporte", resgate: "Resgate", valor: "Valor atualizado" };
  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        {row && f && (
          <>
            <DialogHeader>
              <DialogTitle>{row.inv.name}</DialogTitle>
              <DialogDescription>Aportes, resgates e atualizações de valor.</DialogDescription>
            </DialogHeader>
            {row.events.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nada registrado ainda.</p>
            ) : (
              <ul className="flex flex-col divide-y rounded-2xl border">
                {[...row.events].reverse().map((e) => (
                  <li key={e.id} className="flex items-center gap-3 px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm">{label[e.kind]}</p>
                      <p className="text-xs text-muted-foreground">
                        {e.date.toLocaleDateString("pt-BR")}
                        {e.inBalance && " · já estava no saldo"}
                      </p>
                    </div>
                    <Money value={e.kind === "resgate" ? -e.amount : e.amount} signed={e.kind !== "valor"} className="text-sm font-medium" />
                    <button
                      type="button"
                      aria-label="Desfazer"
                      onClick={() => {
                        f.actions.undoInvestEvent(e.id);
                        toast.success("Desfeito");
                      }}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <Undo2 className="size-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
