"use client";

import * as React from "react";
import { Copy, MessageCircle, Minus, Plus, RotateCcw, Save, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { Field, MoneyField, inputClass } from "@/components/cards/form-bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { activeAccounts, activeCards } from "@/lib/finance/calc";
import { splitByWeights } from "@/lib/finance/splits";
import { useFinance } from "@/lib/finance/use-finance";
import { formatBRL, parseBRL } from "@/lib/format";
import { cn } from "@/lib/utils";
import { openCharge } from "./split-dialogs";

/* ---------- Abrir de qualquer lugar ---------- */

const OPEN_EVENT = "aurum:calculadora";
export const openCalculator = () => window.dispatchEvent(new Event(OPEN_EVENT));

/* ---------- Estado (lembrado neste aparelho, para não perder se fechar sem querer) ---------- */

type CalcPerson = { key: string; name: string; me?: boolean };
type CalcItem = { id: string; name: string; price: string; qty: number; who: string[] };
type CalcState = {
  mode: "igual" | "itens";
  total: string;
  people: CalcPerson[];
  items: CalcItem[];
  service: boolean;
  servicePct: string;
  couvert: string;
  discount: string;
  payer: string;
};

const STORE_KEY = "aurum:calculadora";
const rid = () => Math.random().toString(36).slice(2, 9);
const fresh = (): CalcState => ({
  mode: "igual",
  total: "",
  people: [
    { key: "eu", name: "Você", me: true },
    { key: rid(), name: "" },
  ],
  items: [],
  service: false,
  servicePct: "10",
  couvert: "",
  discount: "",
  payer: "eu",
});
function load(): CalcState {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return { ...fresh(), ...JSON.parse(raw) };
  } catch {
    /* sem armazenamento */
  }
  return fresh();
}
function save(s: CalcState) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(s));
  } catch {
    /* sem armazenamento */
  }
}

const nameOf = (p: CalcPerson, i: number) => p.name.trim() || (p.me ? "Você" : `Pessoa ${i + 1}`);

/** Conta de cada um: itens (ou parte igual) + taxa de serviço + couvert − desconto, fechando exatamente no total. */
function compute(s: CalcState) {
  const n = s.people.length;
  const base = new Map(s.people.map((p) => [p.key, 0]));
  let subtotal = 0;
  if (s.mode === "igual") {
    subtotal = parseBRL(s.total) ?? 0;
    for (const p of s.people) base.set(p.key, subtotal / Math.max(1, n));
  } else {
    for (const it of s.items) {
      const price = (parseBRL(it.price) ?? 0) * Math.max(1, it.qty);
      if (!price) continue;
      const who = it.who.filter((k) => base.has(k));
      const list = who.length ? who : s.people.map((p) => p.key);
      subtotal += price;
      for (const k of list) base.set(k, (base.get(k) ?? 0) + price / list.length);
    }
  }
  const pct = s.service ? (parseBRL(s.servicePct) ?? 0) / 100 : 0;
  const couvert = parseBRL(s.couvert) ?? 0;
  const discount = parseBRL(s.discount) ?? 0;
  const service = subtotal * pct;
  const final = Math.max(0, subtotal + service + couvert * n - discount);
  const beforeDiscount = subtotal + service + couvert * n;
  const raw = s.people.map((p) => {
    const b = base.get(p.key) ?? 0;
    const withExtras = b * (1 + pct) + couvert;
    return beforeDiscount > 0 ? withExtras - (discount * withExtras) / beforeDiscount : 0;
  });
  const parts = final > 0 ? splitByWeights(final, raw.map((r) => Math.max(0, r))) : raw.map(() => 0);
  return {
    subtotal,
    service,
    couvertTotal: couvert * n,
    discount,
    final,
    rows: s.people.map((p, i) => ({ person: p, label: nameOf(p, i), base: base.get(p.key) ?? 0, amount: parts[i] })),
  };
}

function summaryText(s: CalcState, r: ReturnType<typeof compute>, title: string) {
  const lines = [`🧾 ${title || "Divisão da conta"} · total ${formatBRL(r.final)}`];
  if (r.service) lines.push(`(inclui ${formatBRL(r.service)} de taxa de serviço)`);
  lines.push("");
  for (const row of r.rows) lines.push(`• ${row.label}: ${formatBRL(row.amount)}`);
  const payer = s.people.find((p) => p.key === s.payer);
  if (payer) {
    const pi = s.people.indexOf(payer);
    lines.push("", `Quem pagou: ${nameOf(payer, pi)}. Cada um manda a sua parte para ${payer.me ? "mim" : nameOf(payer, pi)} 🙂`);
  }
  return lines.join("\n");
}

/* ---------- Janela ---------- */

export function CalculatorHost() {
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener(OPEN_EVENT, on);
    return () => window.removeEventListener(OPEN_EVENT, on);
  }, []);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">{open && <CalculatorBody onClose={() => setOpen(false)} />}</DialogContent>
    </Dialog>
  );
}

function CalculatorBody({ onClose }: { onClose: () => void }) {
  const f = useFinance();
  const [s, setS] = React.useState<CalcState>(() => load());
  const [saving, setSaving] = React.useState(false);
  const update = (patch: Partial<CalcState> | ((p: CalcState) => CalcState)) =>
    setS((prev) => {
      const next = typeof patch === "function" ? patch(prev) : { ...prev, ...patch };
      save(next);
      return next;
    });
  const r = compute(s);
  const known = f ? f.data.people.filter((p) => !s.people.some((x) => x.name.trim().toLocaleLowerCase("pt-BR") === p.name.toLocaleLowerCase("pt-BR"))) : [];

  // Nome rápido preenche primeiro um lugar vazio (ex.: "Pessoa 2").
  const addPerson = (name = "") =>
    update((p) => {
      const empty = name ? p.people.find((x) => !x.me && !x.name.trim()) : undefined;
      return { ...p, people: empty ? p.people.map((x) => (x.key === empty.key ? { ...x, name } : x)) : [...p.people, { key: rid(), name }] };
    });
  const removePerson = (key: string) =>
    update((p) => ({ ...p, people: p.people.filter((x) => x.key !== key), items: p.items.map((it) => ({ ...it, who: it.who.filter((k) => k !== key) })), payer: p.payer === key ? "eu" : p.payer }));
  const setItem = (id: string, patch: Partial<CalcItem>) => update((p) => ({ ...p, items: p.items.map((it) => (it.id === id ? { ...it, ...patch } : it)) }));
  const addItem = () => update((p) => ({ ...p, items: [...p.items, { id: rid(), name: "", price: "", qty: 1, who: [] }] }));

  const payer = s.people.find((p) => p.key === s.payer);
  const text = summaryText(s, r, "");

  return (
    <div className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>Calculadora de divisão</DialogTitle>
        <DialogDescription>Para a conta do bar ou do restaurante. Fica guardada aqui até você limpar.</DialogDescription>
      </DialogHeader>

      <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
        {(
          [
            ["igual", "Partes iguais"],
            ["itens", "Cada um o seu"],
          ] as const
        ).map(([v, l]) => (
          <button key={v} type="button" onClick={() => update({ mode: v })} className={cn("rounded-lg py-1.5 text-sm font-medium text-muted-foreground", s.mode === v && "bg-card text-foreground shadow-sm")}>
            {l}
          </button>
        ))}
      </div>

      {/* Pessoas */}
      <div className="flex flex-col gap-2">
        <span className="text-xs font-medium text-muted-foreground">Quem está na mesa ({s.people.length})</span>
        <div className="flex flex-wrap gap-2">
          {s.people.map((p, i) => (
            <span key={p.key} className="inline-flex h-8 items-center gap-1 rounded-full border bg-card pr-1 pl-3">
              {p.me ? (
                <span className="text-sm">Você</span>
              ) : (
                <input
                  value={p.name}
                  onChange={(e) => update((st) => ({ ...st, people: st.people.map((x) => (x.key === p.key ? { ...x, name: e.target.value } : x)) }))}
                  placeholder={`Pessoa ${i + 1}`}
                  aria-label={`Nome da pessoa ${i + 1}`}
                  className="w-20 bg-transparent text-sm outline-none placeholder:text-muted-foreground/70"
                />
              )}
              {!p.me && s.people.length > 2 ? (
                <button type="button" onClick={() => removePerson(p.key)} aria-label="Tirar pessoa" className="grid size-6 place-items-center rounded-full text-muted-foreground hover:bg-muted">
                  <X className="size-3.5" />
                </button>
              ) : (
                <span className="w-1" />
              )}
            </span>
          ))}
          <button type="button" onClick={() => addPerson()} className="inline-flex h-8 items-center gap-1 rounded-full border border-dashed px-3 text-sm text-primary hover:bg-muted">
            <Plus className="size-3.5" /> Pessoa
          </button>
        </div>
        {known.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            Rápido:
            {known.slice(0, 6).map((p) => (
              <button key={p.id} type="button" onClick={() => addPerson(p.name)} className="rounded-full bg-muted px-2.5 py-1 hover:text-foreground">
                + {p.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Valores */}
      {s.mode === "igual" ? (
        <Field label="Valor da conta">
          <MoneyField value={s.total} onChange={(v) => update({ total: v })} autoFocus ariaLabel="Valor da conta" />
        </Field>
      ) : (
        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-muted-foreground">O que cada um pediu (sem ninguém marcado, divide entre todos)</span>
          {s.items.length === 0 && <p className="rounded-xl bg-muted/50 px-3 py-2.5 text-xs text-muted-foreground">Adicione os itens da comanda: pizza para todos, cerveja só para quem bebeu…</p>}
          <ul className="flex flex-col gap-2">
            {s.items.map((it, idx) => (
              <li key={it.id} className="flex flex-col gap-2 rounded-2xl border p-2.5">
                <div className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-2 sm:grid-cols-[1fr_7rem_auto_auto]">
                  <input
                    value={it.name}
                    onChange={(e) => setItem(it.id, { name: e.target.value })}
                    placeholder={`Item ${idx + 1}`}
                    aria-label="Nome do item"
                    className={cn(inputClass, "col-span-4 h-9 min-w-0 sm:col-span-1")}
                  />
                  <div className="min-w-0">
                    <MoneyField value={it.price} onChange={(v) => setItem(it.id, { price: v })} ariaLabel="Preço" />
                  </div>
                  <span className="inline-flex shrink-0 items-center rounded-lg border">
                    <button type="button" onClick={() => setItem(it.id, { qty: Math.max(1, it.qty - 1) })} aria-label="Menos" className="grid size-8 place-items-center text-muted-foreground">
                      <Minus className="size-3.5" />
                    </button>
                    <span className="w-5 text-center text-sm tabular-nums">{it.qty}</span>
                    <button type="button" onClick={() => setItem(it.id, { qty: it.qty + 1 })} aria-label="Mais" className="grid size-8 place-items-center text-muted-foreground">
                      <Plus className="size-3.5" />
                    </button>
                  </span>
                  <button type="button" onClick={() => update((p) => ({ ...p, items: p.items.filter((x) => x.id !== it.id) }))} aria-label="Tirar item" className="text-muted-foreground hover:text-expense">
                    <Trash2 className="size-4" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {s.people.map((p, i) => {
                    const on = it.who.includes(p.key);
                    return (
                      <button
                        key={p.key}
                        type="button"
                        onClick={() => setItem(it.id, { who: on ? it.who.filter((k) => k !== p.key) : [...it.who, p.key] })}
                        aria-pressed={on}
                        className={cn("rounded-full border px-2.5 py-0.5 text-xs", on ? "border-primary/50 bg-accent text-accent-foreground" : "text-muted-foreground")}
                      >
                        {nameOf(p, i)}
                      </button>
                    );
                  })}
                  <span className="ml-auto self-center text-[11px] text-muted-foreground">{it.who.length ? `${it.who.length} ${it.who.length === 1 ? "pessoa" : "pessoas"}` : "todos"}</span>
                </div>
              </li>
            ))}
          </ul>
          <Button type="button" variant="outline" size="sm" className="gap-1.5 self-start" onClick={addItem}>
            <Plus className="size-4" /> Item
          </Button>
        </div>
      )}

      {/* Extras */}
      <div className="grid grid-cols-3 gap-2">
        <label className={cn("flex flex-col gap-1.5 rounded-xl border p-2.5", s.service && "border-primary/40 bg-primary/5")}>
          <span className="flex items-center justify-between gap-1 text-xs font-medium text-muted-foreground">
            Serviço
            <input type="checkbox" checked={s.service} onChange={(e) => update({ service: e.target.checked })} className="size-4 accent-[var(--primary)]" />
          </span>
          <span className="flex items-center gap-1">
            <input inputMode="decimal" value={s.servicePct} onChange={(e) => update({ servicePct: e.target.value, service: true })} aria-label="Porcentagem do serviço" className="w-full bg-transparent text-sm outline-none" />
            <span className="text-sm text-muted-foreground">%</span>
          </span>
        </label>
        <label className="flex flex-col gap-1.5 rounded-xl border p-2.5">
          <span className="text-xs font-medium text-muted-foreground">Couvert/pessoa</span>
          <input inputMode="decimal" value={s.couvert} onChange={(e) => update({ couvert: e.target.value })} placeholder="R$ 0" aria-label="Couvert por pessoa" className="w-full bg-transparent text-sm outline-none" />
        </label>
        <label className="flex flex-col gap-1.5 rounded-xl border p-2.5">
          <span className="text-xs font-medium text-muted-foreground">Desconto</span>
          <input inputMode="decimal" value={s.discount} onChange={(e) => update({ discount: e.target.value })} placeholder="R$ 0" aria-label="Desconto" className="w-full bg-transparent text-sm outline-none" />
        </label>
      </div>

      {/* Resultado */}
      <div className="flex flex-col gap-2 rounded-2xl border border-primary/30 bg-primary/5 p-3">
        <p className="flex items-baseline justify-between text-sm">
          <span className="text-muted-foreground">Total da conta</span>
          <span className="cn-font-heading text-xl font-semibold">{formatBRL(r.final)}</span>
        </p>
        {(r.service > 0 || r.couvertTotal > 0 || r.discount > 0) && (
          <p className="-mt-1 text-[11px] text-muted-foreground">
            {formatBRL(r.subtotal)} de consumo
            {r.service > 0 && ` + ${formatBRL(r.service)} de serviço`}
            {r.couvertTotal > 0 && ` + ${formatBRL(r.couvertTotal)} de couvert`}
            {r.discount > 0 && ` − ${formatBRL(r.discount)} de desconto`}
          </p>
        )}
        <ul className="flex flex-col divide-y divide-primary/15">
          {r.rows.map((row) => (
            <li key={row.person.key} className="flex items-center justify-between gap-3 py-1.5 text-sm">
              <span className={cn("truncate", row.person.me && "font-medium")}>{row.label}</span>
              <span className="flex items-baseline gap-2">
                {payer && payer.key !== row.person.key && r.final > 0 && (
                  <span className="text-[11px] text-muted-foreground">
                    {row.person.me ? `você paga a ${nameOf(payer, s.people.indexOf(payer))}` : `paga a ${payer.me ? "você" : nameOf(payer, s.people.indexOf(payer))}`}
                  </span>
                )}
                <span className="font-semibold tabular-nums">{formatBRL(row.amount)}</span>
              </span>
            </li>
          ))}
        </ul>
        <label className="flex items-center justify-between gap-2 border-t border-primary/15 pt-2 text-xs text-muted-foreground">
          Quem pagou a conta?
          <select value={s.payer} onChange={(e) => update({ payer: e.target.value })} className={cn(inputClass, "h-8 w-auto")}>
            {s.people.map((p, i) => (
              <option key={p.key} value={p.key}>
                {nameOf(p, i)}
              </option>
            ))}
            <option value="cada">Cada um pagou o seu</option>
          </select>
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5"
          disabled={!r.final}
          onClick={() =>
            navigator.clipboard
              .writeText(text)
              .then(() => toast.success("Resumo copiado"))
              .catch(() => toast.error("Não foi possível copiar"))
          }
        >
          <Copy className="size-4" /> Copiar
        </Button>
        <Button type="button" variant="outline" size="sm" className="gap-1.5" disabled={!r.final} onClick={() => openCharge(text)}>
          <MessageCircle className="size-4" /> WhatsApp
        </Button>
        {f && s.payer !== "cada" && (
          <Button type="button" size="sm" className="gap-1.5 bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)]" disabled={!r.final} onClick={() => setSaving(true)}>
            <Save className="size-4" /> Salvar em Dividir gastos
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="ml-auto gap-1.5 text-muted-foreground"
          onClick={() => {
            const n = fresh();
            save(n);
            setS(n);
          }}
        >
          <RotateCcw className="size-4" /> Limpar
        </Button>
      </div>

      {saving && f && <SaveToSplits state={s} result={r} onDone={onClose} onCancel={() => setSaving(false)} />}
    </div>
  );
}

/** Salvar o resultado como divisão (e, se você pagou, lançar o gasto). */
function SaveToSplits({ state, result, onDone, onCancel }: { state: CalcState; result: ReturnType<typeof compute>; onDone: () => void; onCancel: () => void }) {
  const f = useFinance()!;
  const sources = [
    ...activeCards(f.data).map((c) => ({ id: `card:${c.id}`, label: `Cartão ${c.name}` })),
    ...activeAccounts(f.data).map((a) => ({ id: `account:${a.id}`, label: `Conta ${a.name}` })),
  ];
  const [description, setDescription] = React.useState("Conta do restaurante");
  const [launch, setLaunch] = React.useState(true);
  const [source, setSource] = React.useState(sources[0]?.id ?? "");
  const iPaid = state.payer === "eu";

  const confirm = () => {
    // Cada nome vira (ou reaproveita) uma pessoa salva.
    const idFor = new Map<string, string | null>();
    state.people.forEach((p, i) => {
      if (p.me) return idFor.set(p.key, null);
      const name = nameOf(p, i);
      const found = f.data.people.find((x) => x.name.toLocaleLowerCase("pt-BR") === name.toLocaleLowerCase("pt-BR"));
      idFor.set(p.key, found?.id ?? f.actions.addPerson(name));
    });
    const shares = result.rows.filter((row) => row.amount > 0).map((row) => ({ personId: idFor.get(row.person.key)!, amount: row.amount }));
    let transactionId: string | undefined;
    if (iPaid && launch && source) {
      const [kind, id] = source.split(":");
      const r = f.actions.addTransaction({ date: f.now, description: description.trim() || "Divisão", amount: result.final, kind: "expense", categoryId: "alimentacao", cardId: kind === "card" ? id : undefined, accountId: kind === "account" ? id : undefined });
      if (r.error) return toast.error(r.error);
      transactionId = r.id;
    }
    f.actions.saveSplit({ date: f.now, description: description.trim() || "Divisão", total: result.final, payerId: idFor.get(state.payer) ?? null, shares, transactionId, categoryId: "alimentacao" });
    save(fresh()); // a próxima conta começa do zero
    toast.success("Salvo em Dividir gastos", { description: iPaid ? "Cada pessoa agora te deve a parte dela." : "A sua parte ficou como dívida com quem pagou." });
    onDone();
  };

  return (
    <div className="flex flex-col gap-3 rounded-2xl border p-3">
      <Field label="Nome da divisão">
        <input value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} autoFocus />
      </Field>
      {iPaid && (
        <label className="flex cursor-pointer items-start gap-3 text-sm select-none">
          <input type="checkbox" checked={launch} onChange={(e) => setLaunch(e.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" />
          <span className="flex-1">
            Lançar o gasto de {formatBRL(result.final)} (só a sua parte conta)
            {launch && (
              <select value={source} onChange={(e) => setSource(e.target.value)} className={cn(inputClass, "mt-2")}>
                {sources.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.label}
                  </option>
                ))}
              </select>
            )}
          </span>
        </label>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          Voltar
        </Button>
        <Button type="button" size="sm" className="bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)]" onClick={confirm}>
          Salvar
        </Button>
      </div>
    </div>
  );
}
