"use client";

import * as React from "react";
import { MessageCircle, Pencil, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";

import { Field, MoneyField, inputClass } from "@/components/cards/form-bits";
import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { pickerCategories, type CategoryId } from "@/lib/categories";
import { activeAccounts, activeCards } from "@/lib/finance/calc";
import { chargeMessage, myShareOf, personBalances, personName, type PersonBalance } from "@/lib/finance/splits";
import type { Split, SplitGroup } from "@/lib/finance/types";
import { useFinance } from "@/lib/finance/use-finance";
import { formatBRL, parseBRL, toInputBRL } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PeoplePicker, SplitEditor, computeShares, draftFromShares, emptyDraft, type SplitDraft } from "./split-editor";

const toInputDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fromInputDate = (s: string, now: Date) => {
  const [y, m, d] = s.split("-").map(Number);
  return toInputDate(now) === s ? now : new Date(y, m - 1, d, 12);
};

/** Abre o WhatsApp com a mensagem de cobrança (você escolhe o contato e envia). */
export function openCharge(text: string) {
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
}

/* ---------- Nova divisão / editar ---------- */

export type SplitFormTarget = { split?: Split; groupId?: string; payerId?: string | null } | null;

function SplitForm({ target, onDone }: { target: NonNullable<SplitFormTarget>; onDone: () => void }) {
  const f = useFinance()!;
  const { split } = target;
  const linked = split?.transactionId ? f.data.transactions.find((t) => t.id === split.transactionId) : undefined;
  const sources = [
    ...activeCards(f.data).map((c) => ({ id: `card:${c.id}`, label: `Cartão ${c.name}` })),
    ...activeAccounts(f.data).map((a) => ({ id: `account:${a.id}`, label: `Conta ${a.name}` })),
  ];
  const group0 = f.data.splitGroups.find((g) => g.id === (split?.groupId ?? target.groupId));
  const [description, setDescription] = React.useState(split?.description ?? "");
  const [amount, setAmount] = React.useState(split ? toInputBRL(split.total) : "");
  const [date, setDate] = React.useState(toInputDate(split?.date ?? f.now));
  const [category, setCategory] = React.useState<CategoryId>((split?.categoryId as CategoryId) ?? "alimentacao");
  const [payer, setPayer] = React.useState<string>(split ? (split.payerId ?? "eu") : (target.payerId ?? "eu"));
  const [groupId, setGroupId] = React.useState(group0?.id ?? "");
  const [draft, setDraft] = React.useState<SplitDraft>(
    split ? draftFromShares(split.shares, split.total) : { ...emptyDraft(), participants: [null, ...(group0?.memberIds ?? [])] },
  );
  const [launch, setLaunch] = React.useState(true);
  const [source, setSource] = React.useState(sources[0]?.id ?? "");
  const [tried, setTried] = React.useState(false);

  const total = parseBRL(amount) ?? 0;
  const { shares, error } = computeShares(total, draft);
  const payerId = payer === "eu" ? null : payer;
  const others = shares.filter((s) => s.personId !== payerId);
  const errors = {
    description: !description.trim() ? "Escreva o que foi" : undefined,
    amount: total <= 0 ? "Informe o valor" : undefined,
    split: error ?? (others.length === 0 && shares.length ? "Escolha com quem dividir" : undefined),
  };
  const err = (k: keyof typeof errors) => (tried ? errors[k] : undefined);
  const mine = shares.find((s) => s.personId === null)?.amount ?? 0;

  const chooseGroup = (id: string) => {
    setGroupId(id);
    const g = f.data.splitGroups.find((x) => x.id === id);
    if (g) setDraft((d) => ({ ...d, participants: [...new Set([null, ...g.memberIds, ...d.participants.filter((p) => p !== null)])] }));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    const when = fromInputDate(date, f.now);
    let transactionId = split?.transactionId;
    // Você pagou e quer lançar agora: cria o gasto (valor cheio) e liga à divisão.
    if (!split && payerId === null && launch && source) {
      const [kind, id] = source.split(":");
      const r = f.actions.addTransaction({ date: when, description: description.trim(), amount: total, kind: "expense", categoryId: category, cardId: kind === "card" ? id : undefined, accountId: kind === "account" ? id : undefined });
      if (r.error) return toast.error(r.error);
      transactionId = r.id;
    }
    f.actions.saveSplit({ id: split?.id, date: when, description: description.trim(), total, payerId, shares, groupId: groupId || undefined, transactionId, categoryId: category });
    toast.success(split ? "Divisão atualizada" : "Divisão registrada", {
      description: payerId === null ? `Você tem ${formatBRL(total - mine)} a receber.` : `Você deve ${formatBRL(mine)} a ${personName(f.data, payerId)}.`,
    });
    onDone();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{split ? "Editar divisão" : "Nova divisão"}</DialogTitle>
        <DialogDescription>Quem pagou e a parte de cada um. Só a sua parte conta como gasto seu.</DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-[1fr_auto] gap-3">
        <Field label="O que foi" error={err("description")}>
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ex.: Pizza, Uber, Mercado" className={inputClass} autoFocus={!split} />
        </Field>
        <Field label="Valor total" error={err("amount")}>
          {linked ? (
            <span className={cn(inputClass, "flex w-32 items-center bg-muted/50")}>{formatBRL(total)}</span>
          ) : (
            <div className="w-32">
              <MoneyField value={amount} onChange={setAmount} ariaLabel="Valor total" />
            </div>
          )}
        </Field>
      </div>
      {linked && <p className="-mt-2 text-[11px] text-muted-foreground">O valor vem do lançamento. Para mudar, edite o gasto em Lançamentos.</p>}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Quem pagou">
          <select value={payer} onChange={(e) => setPayer(e.target.value)} className={inputClass} disabled={!!linked}>
            <option value="eu">Você</option>
            {f.data.people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Data">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Categoria">
          <select value={category} onChange={(e) => setCategory(e.target.value as CategoryId)} className={inputClass}>
            {pickerCategories(category).map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Grupo (opcional)">
          <select value={groupId} onChange={(e) => chooseGroup(e.target.value)} className={inputClass}>
            <option value="">Sem grupo</option>
            {f.data.splitGroups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Dividir entre</span>
        <SplitEditor total={total} draft={draft} onChange={setDraft} hint="Tire você da divisão se a compra é toda de outra pessoa." />
        {err("split") && !error && <span className="text-[11px] text-expense">{err("split")}</span>}
      </div>
      {!split && payerId === null && (
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm select-none">
          <input type="checkbox" checked={launch} onChange={(e) => setLaunch(e.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" />
          <span className="flex-1">
            Lançar o gasto agora
            <span className="block text-[11px] text-muted-foreground">
              {launch ? "Sai o valor cheio da conta ou entra na fatura; nos seus gastos conta só a sua parte." : "Já lançou? Divida pelo próprio lançamento: Lançamentos → toque no gasto → Dividir."}
            </span>
            {launch && (
              <select value={source} onChange={(e) => setSource(e.target.value)} className={cn(inputClass, "mt-2")} onClick={(e) => e.stopPropagation()}>
                {sources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            )}
          </span>
        </label>
      )}
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" className="bg-gold-gradient px-5 font-semibold text-[oklch(0.22_0.03_70)]">
          {split ? "Salvar" : "Registrar"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function SplitFormDialog({ target, onClose }: { target: SplitFormTarget; onClose: () => void }) {
  const ready = !!useFinance();
  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">{target && ready && <SplitForm key={target.split?.id ?? "new"} target={target} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

/* ---------- Recebi / Paguei ---------- */

export type SettleTarget = { personId: string; direction: "in" | "out" } | null;

function SettleForm({ target, onDone }: { target: NonNullable<SettleTarget>; onDone: () => void }) {
  const f = useFinance()!;
  const b = personBalances(f.data, f.now).find((x) => x.person.id === target.personId);
  const accounts = activeAccounts(f.data);
  const [dir, setDir] = React.useState(target.direction);
  const suggested = b ? (dir === "in" ? Math.max(0, b.balance) : Math.max(0, -b.balance)) : 0;
  const [amount, setAmount] = React.useState<string | null>(null);
  const [accountId, setAccountId] = React.useState(accounts[0]?.id ?? "");
  const [date, setDate] = React.useState(toInputDate(f.now));
  const [inBalance, setInBalance] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const name = b?.person.name ?? "";
  const value = amount !== null ? parseBRL(amount) : suggested;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!value || value <= 0) return setError("Informe o valor.");
    const id = f.actions.settle({ personId: target.personId, amount: dir === "in" ? value : -value, date: fromInputDate(date, f.now), accountId: accountId || undefined, inBalance });
    toast.success(dir === "in" ? `Recebido de ${name}` : `Pago a ${name}`, {
      description: inBalance ? `${formatBRL(value)} · já estava no saldo` : `${formatBRL(value)} ${dir === "in" ? "entrou na" : "saiu da"} conta.`,
      action: { label: "Desfazer", onClick: () => f.actions.undoSettlement(id) },
    });
    onDone();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{dir === "in" ? `Recebi de ${name}` : `Paguei a ${name}`}</DialogTitle>
        <DialogDescription>
          {b && b.balance > 0 ? `${name} te deve ${formatBRL(b.balance)}.` : b && b.balance < 0 ? `Você deve ${formatBRL(-b.balance)} a ${name}.` : "Vocês estão quites."} Não conta como renda nem como gasto: é só acerto.
        </DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
        {(
          [
            ["in", `${name} me pagou`],
            ["out", `Eu paguei a ${name}`],
          ] as const
        ).map(([v, l]) => (
          <button
            key={v}
            type="button"
            onClick={() => {
              setDir(v);
              setAmount(null);
            }}
            className={cn("truncate rounded-lg px-2 py-1.5 text-xs font-medium text-muted-foreground", dir === v && "bg-card text-foreground shadow-sm")}
          >
            {l}
          </button>
        ))}
      </div>
      <Field label="Valor" hint={amount === null && suggested > 0 ? "Valor total em aberto. Pode ser só uma parte." : undefined}>
        <MoneyField value={amount ?? (suggested > 0 ? toInputBRL(suggested) : "")} onChange={setAmount} autoFocus ariaLabel="Valor do acerto" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={dir === "in" ? "Caiu na conta" : "Saiu da conta"}>
          <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className={inputClass}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Data">
          <input type="date" value={date} max={toInputDate(f.now)} onChange={(e) => setDate(e.target.value)} className={inputClass} />
        </Field>
      </div>
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm select-none">
        <input type="checkbox" checked={inBalance} onChange={(e) => setInBalance(e.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" />
        <span>
          Já está no saldo da conta (só para registrar)
          <span className="block text-[11px] text-muted-foreground">Marque se o saldo que você informou já tem este Pix. O saldo não muda.</span>
        </span>
      </label>
      {error && <p className="rounded-xl bg-expense/10 px-3 py-2 text-sm text-expense">{error}</p>}
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" className="bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)]">
          {dir === "in" ? "Recebi" : "Paguei"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function SettleDialog({ target, onClose }: { target: SettleTarget; onClose: () => void }) {
  const ready = !!useFinance();
  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">{target && ready && <SettleForm key={target.personId} target={target} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

/* ---------- Pessoa: histórico ---------- */

export function PersonDialog({
  personId,
  onClose,
  onSettle,
  onEditSplit,
}: {
  personId: string | null;
  onClose: () => void;
  onSettle: (dir: "in" | "out") => void;
  onEditSplit: (s: Split) => void;
}) {
  const f = useFinance();
  const b: PersonBalance | undefined = f && personId ? personBalances(f.data, f.now).find((x) => x.person.id === personId) : undefined;
  const [renaming, setRenaming] = React.useState<string | null>(null);
  if (!f) return null;
  const debts = b ? f.data.fixedBills.filter((x) => x.person && x.person.toLocaleLowerCase("pt-BR") === b.person.name.toLocaleLowerCase("pt-BR")) : [];

  return (
    <Dialog
      open={!!b}
      onOpenChange={(o) => {
        if (!o) {
          setRenaming(null);
          onClose();
        }
      }}
    >
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        {b && (
          <div className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                {renaming !== null ? (
                  <input
                    autoFocus
                    value={renaming}
                    onChange={(e) => setRenaming(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && renaming.trim()) {
                        f.actions.renamePerson(b.person.id, renaming);
                        setRenaming(null);
                      }
                    }}
                    onBlur={() => {
                      if (renaming.trim()) f.actions.renamePerson(b.person.id, renaming);
                      setRenaming(null);
                    }}
                    className={cn(inputClass, "h-8")}
                  />
                ) : (
                  <>
                    {b.person.name}
                    <button type="button" onClick={() => setRenaming(b.person.name)} aria-label="Mudar nome" className="text-muted-foreground hover:text-foreground">
                      <Pencil className="size-3.5" />
                    </button>
                  </>
                )}
              </DialogTitle>
              <DialogDescription>
                {b.balance > 0.004 ? (
                  <>
                    Te deve <Money value={b.balance} className="font-semibold text-income" />
                  </>
                ) : b.balance < -0.004 ? (
                  <>
                    Você deve <Money value={-b.balance} className="font-semibold text-expense" />
                  </>
                ) : (
                  "Vocês estão quites."
                )}
                {b.future > 0 && (
                  <>
                    {" "}· mais <Money value={b.future} /> em parcelas a vencer
                  </>
                )}
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => onSettle("in")}>
                Recebi
              </Button>
              <Button size="sm" variant="outline" onClick={() => onSettle("out")}>
                Paguei
              </Button>
              {b.balance > 0.004 && (
                <Button size="sm" variant="outline" className="gap-1.5" onClick={() => openCharge(chargeMessage(f.data, f.now, b, formatBRL))}>
                  <MessageCircle className="size-4" /> Cobrar
                </Button>
              )}
            </div>
            <div>
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">Histórico</p>
              {b.ledger.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nada ainda.</p>
              ) : (
                <ul className="flex flex-col divide-y rounded-2xl border">
                  {b.ledger.map((e, i) => (
                    <li key={i} className="flex items-center gap-3 px-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm">{e.description}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {e.date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" })}
                          {e.detail && ` · ${e.detail}`}
                          {e.future > 0 && ` · a vencer ${formatBRL(e.future)}`}
                        </p>
                      </div>
                      <Money value={e.amount} signed className="shrink-0 text-sm font-medium" />
                      {e.split && (
                        <button type="button" onClick={() => onEditSplit(e.split!)} aria-label="Editar divisão" className="text-muted-foreground hover:text-foreground">
                          <Pencil className="size-3.5" />
                        </button>
                      )}
                      {e.settlement && (
                        <button
                          type="button"
                          onClick={() => {
                            f.actions.undoSettlement(e.settlement!.id);
                            toast.success("Acerto desfeito");
                          }}
                          aria-label="Desfazer acerto"
                          className="text-muted-foreground hover:text-foreground"
                        >
                          <Undo2 className="size-3.5" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-1.5 text-[11px] text-muted-foreground">Verde: aumenta o que te devem. Vermelho: aumenta o que você deve ou abate do que te deviam.</p>
            </div>
            {debts.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-medium text-muted-foreground">Parcelamentos com {b.person.name}</p>
                <ul className="flex flex-col gap-1.5 text-sm">
                  {debts.map((d) => (
                    <li key={d.id} className="flex justify-between gap-2 rounded-xl bg-muted/50 px-3 py-2">
                      <span className="truncate">{d.name}</span>
                      <a href="/parcelamentos" className="shrink-0 text-xs text-primary hover:underline">
                        Ver em Parcelamentos
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {b.ledger.length === 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="self-start gap-1.5 text-expense hover:text-expense"
                onClick={() => {
                  f.actions.deletePerson(b.person.id);
                  onClose();
                  toast.success("Pessoa removida");
                }}
              >
                <Trash2 className="size-4" /> Remover pessoa
              </Button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/* ---------- Grupo ---------- */

export type GroupTarget = { group?: SplitGroup } | null;

function GroupForm({ target, onDone }: { target: NonNullable<GroupTarget>; onDone: () => void }) {
  const f = useFinance()!;
  const [name, setName] = React.useState(target.group?.name ?? "");
  const [members, setMembers] = React.useState<string[]>(target.group?.memberIds ?? []);
  const [tried, setTried] = React.useState(false);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!name.trim() || !members.length) return;
    f.actions.saveGroup({ id: target.group?.id, name: name.trim(), memberIds: members });
    toast.success(target.group ? "Grupo atualizado" : "Grupo criado");
    onDone();
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{target.group ? "Editar grupo" : "Novo grupo"}</DialogTitle>
        <DialogDescription>Para viagens, casa ou turma: as divisões do grupo ficam juntas.</DialogDescription>
      </DialogHeader>
      <Field label="Nome" error={tried && !name.trim() ? "Dê um nome ao grupo" : undefined}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Viagem Chile" className={inputClass} autoFocus />
      </Field>
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Quem participa (além de você)</span>
        <PeoplePicker includeMe={false} selected={members} onToggle={(id) => id && setMembers((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]))} />
        {tried && !members.length && <span className="text-[11px] text-expense">Escolha pelo menos uma pessoa</span>}
      </div>
      <DialogFooter className={cn(target.group && "sm:justify-between")}>
        {target.group && (
          <Button
            type="button"
            variant="ghost"
            className="gap-1.5 text-expense hover:text-expense"
            onClick={() => {
              f.actions.deleteGroup(target.group!.id);
              toast.success("Grupo apagado", { description: "As divisões continuam, só sem grupo." });
              onDone();
            }}
          >
            <Trash2 className="size-4" /> Apagar
          </Button>
        )}
        <div className="flex gap-2">
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancelar
          </Button>
          <Button type="submit" className="bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)]">
            Salvar
          </Button>
        </div>
      </DialogFooter>
    </form>
  );
}

export function GroupDialog({ target, onClose }: { target: GroupTarget; onClose: () => void }) {
  const ready = !!useFinance();
  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">{target && ready && <GroupForm target={target} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

export { myShareOf };
