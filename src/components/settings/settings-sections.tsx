"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { Download, EyeOff, FileSpreadsheet, FlaskConical, Monitor, Moon, Palette, Pencil, Plus, RotateCcw, Sun, Tags, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Field, inputClass } from "@/components/cards/form-bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PRIVACY_START_KEY, useFlag, writeFlag } from "@/lib/app-state";
import { CATEGORIES, CATEGORY_ICONS, MAX_CATEGORIES, PROTECTED_CATEGORIES, nextCustomSlot, type Category, type CategoryId } from "@/lib/categories";
import { firstDataMonth, transactionsCsv } from "@/lib/finance/reports";
import { useFinanceStore } from "@/lib/finance/store";
import { useFinance } from "@/lib/finance/use-finance";
import { cn } from "@/lib/utils";
import { Switch } from "./switch";

/** Cartão padrão das seções de Ajustes. */
export function SettingsCard({ id, icon: Icon, title, description, children }: { id: string; icon: React.ElementType; title: string; description: string; children: React.ReactNode }) {
  return (
    <section id={id} className="flex scroll-mt-24 flex-col gap-5 rounded-3xl border bg-card p-5 shadow-sm sm:p-6">
      <header className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
          <Icon className="size-5" />
        </span>
        <div>
          <h2 className="cn-font-heading text-base font-semibold">{title}</h2>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
      </header>
      {children}
    </section>
  );
}

const download = (content: string, name: string, type: string) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
};
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/* ---------- Aparência ---------- */

export function AppearanceSection() {
  const { theme, setTheme } = useTheme();
  const privacyStart = useFlag(PRIVACY_START_KEY);
  // Só no navegador sabemos o tema escolhido (evita erro de hidratação).
  const mounted = React.useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const options = [
    { value: "dark", label: "Escuro", icon: Moon },
    { value: "light", label: "Claro", icon: Sun },
    { value: "system", label: "Automático", icon: Monitor },
  ];
  return (
    <SettingsCard id="aparencia" icon={Palette} title="Aparência" description="Tema e privacidade. Vale para este aparelho.">
      <div className="grid grid-cols-3 gap-2">
        {options.map(({ value, label, icon: Icon }) => {
          const on = mounted && theme === value;
          return (
            <button
              key={value}
              type="button"
              onClick={() => setTheme(value)}
              aria-pressed={on}
              className={cn("flex flex-col items-center gap-1.5 rounded-2xl border p-3 text-sm transition-colors", on ? "border-primary/60 bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted")}
            >
              <Icon className="size-5" />
              {label}
            </button>
          );
        })}
      </div>
      <p className="-mt-2 text-[11px] text-muted-foreground">Automático segue o tema do celular ou do computador.</p>
      <div className="flex items-center gap-3 rounded-2xl bg-muted/50 px-3 py-3">
        <EyeOff className="size-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">Abrir com os valores escondidos</p>
          <p className="text-xs text-muted-foreground">Para usar em público: o app abre com R$ •••. Toque no olho para mostrar.</p>
        </div>
        <Switch checked={privacyStart} onChange={(v) => writeFlag(PRIVACY_START_KEY, v)} label="Abrir com os valores escondidos" />
      </div>
    </SettingsCard>
  );
}

/* ---------- Categorias ---------- */

type Editing = { category?: Category } | null;

export function CategoriesSection() {
  const f = useFinance();
  const [editing, setEditing] = React.useState<Editing>(null);
  const [removing, setRemoving] = React.useState<Category | null>(null);
  if (!f) return null;
  const { data } = f;
  const usage = (id: CategoryId) => data.transactions.filter((t) => t.categoryId === id).length;
  const free = nextCustomSlot(data.categories);
  const count = CATEGORIES.length;

  return (
    <SettingsCard id="categorias" icon={Tags} title="Categorias" description={`Renomeie, troque o ícone, esconda as que não usa ou crie novas (até ${MAX_CATEGORIES}).`}>
      <ul className="flex flex-col divide-y rounded-2xl border">
        {CATEGORIES.map((c) => {
          const Icon = c.icon;
          const n = usage(c.id);
          return (
            <li key={c.id} className={cn("flex items-center gap-3 px-3 py-2.5", c.hidden && "opacity-60")}>
              <span className="grid size-9 shrink-0 place-items-center rounded-xl" style={{ background: `color-mix(in oklch, ${c.color} 16%, transparent)`, color: c.color }}>
                <Icon className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-sm font-medium">
                  <span className="truncate">{c.label}</span>
                  {c.hidden && <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">Escondida</span>}
                  {c.custom && <span className="shrink-0 rounded-full bg-primary/12 px-2 py-0.5 text-[10px] text-primary">Sua</span>}
                </p>
                <p className="text-xs text-muted-foreground">
                  {n} {n === 1 ? "lançamento" : "lançamentos"}
                </p>
              </div>
              <Button size="icon-sm" variant="ghost" aria-label={`Editar ${c.label}`} onClick={() => setEditing({ category: c })}>
                <Pencil className="size-3.5" />
              </Button>
              {c.custom && !PROTECTED_CATEGORIES.includes(c.id) && (
                <Button size="icon-sm" variant="ghost" aria-label={`Apagar ${c.label}`} className="text-muted-foreground hover:text-expense" onClick={() => setRemoving(c)}>
                  <Trash2 className="size-3.5" />
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {count} de {MAX_CATEGORIES}. {free ? "As cores são fixas para os gráficos continuarem fáceis de ler." : "Chegou ao limite: use \"Outros\" ou apague uma das suas."}
        </p>
        <Button size="sm" variant="outline" className="gap-1.5" disabled={!free} onClick={() => setEditing({})}>
          <Plus className="size-4" /> Nova categoria
        </Button>
      </div>
      <CategoryDialog target={editing} onClose={() => setEditing(null)} />
      <DeleteCategoryDialog category={removing} onClose={() => setRemoving(null)} />
    </SettingsCard>
  );
}

function CategoryDialog({ target, onClose }: { target: Editing; onClose: () => void }) {
  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">{target && <CategoryForm key={target.category?.id ?? "new"} target={target} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

function CategoryForm({ target, onDone }: { target: NonNullable<Editing>; onDone: () => void }) {
  const f = useFinance()!;
  const c = target.category;
  const [label, setLabel] = React.useState(c?.label ?? "");
  const [icon, setIcon] = React.useState(c?.iconName ?? "Sparkles");
  const [hidden, setHidden] = React.useState(!!c?.hidden);
  const slot = c ? f.data.categories.find((x) => x.id === c.id)?.slot : nextCustomSlot(f.data.categories);
  const color = c?.color ?? `var(--cat-${slot})`;
  const Preview = CATEGORY_ICONS[icon];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return toast.error("Dê um nome à categoria");
    if (!c && !slot) return toast.error("Chegou ao limite de categorias");
    const id = c?.id ?? `c-${crypto.randomUUID().slice(0, 8)}`;
    f.actions.saveCategory({ id, label: label.trim(), icon, hidden, custom: !!(c?.custom || !c), slot: c?.custom || !c ? (slot ?? undefined) : undefined });
    toast.success(c ? "Categoria atualizada" : "Categoria criada");
    onDone();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{c ? "Editar categoria" : "Nova categoria"}</DialogTitle>
        <DialogDescription>{c?.custom || !c ? "Uma cor fixa é reservada para ela nos gráficos." : "Categoria do app: dá para renomear, trocar o ícone e esconder."}</DialogDescription>
      </DialogHeader>
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl" style={{ background: `color-mix(in oklch, ${color} 16%, transparent)`, color }}>
          <Preview className="size-5" />
        </span>
        <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Ex.: Pet, Educação, Casa" aria-label="Nome da categoria" className={inputClass} autoFocus maxLength={24} />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Ícone</span>
        <div className="grid grid-cols-8 gap-1.5">
          {Object.entries(CATEGORY_ICONS).map(([name, Icon]) => (
            <button
              key={name}
              type="button"
              onClick={() => setIcon(name)}
              aria-pressed={icon === name}
              aria-label={name}
              className={cn("grid aspect-square place-items-center rounded-lg border transition-colors", icon === name ? "border-primary/60 bg-accent text-primary" : "text-muted-foreground hover:bg-muted")}
            >
              <Icon className="size-4" />
            </button>
          ))}
        </div>
      </div>
      {c && (
        <label className="flex items-center gap-3 rounded-xl border p-3 text-sm">
          <div className="min-w-0 flex-1">
            <p>Esconder</p>
            <p className="text-[11px] text-muted-foreground">Some dos formulários; os lançamentos antigos continuam com ela.</p>
          </div>
          <Switch checked={hidden} onChange={setHidden} label="Esconder categoria" />
        </label>
      )}
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" className="bg-gold-gradient font-semibold text-[oklch(0.22_0.03_70)]">
          Salvar
        </Button>
      </DialogFooter>
    </form>
  );
}

function DeleteCategoryDialog({ category, onClose }: { category: Category | null; onClose: () => void }) {
  const f = useFinance();
  const [moveTo, setMoveTo] = React.useState<CategoryId>("outros");
  if (!f) return null;
  const n = category ? f.data.transactions.filter((t) => t.categoryId === category.id).length : 0;
  return (
    <Dialog open={!!category} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        {category && (
          <>
            <DialogHeader>
              <DialogTitle>Apagar &quot;{category.label}&quot;?</DialogTitle>
              <DialogDescription>
                {n} {n === 1 ? "lançamento vai" : "lançamentos vão"} para a categoria escolhida abaixo, junto com contas fixas e divisões. O limite de orçamento dela sai.
              </DialogDescription>
            </DialogHeader>
            <Field label="Mover para">
              <select value={moveTo} onChange={(e) => setMoveTo(e.target.value)} className={inputClass}>
                {CATEGORIES.filter((c) => c.id !== category.id).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </Field>
            <DialogFooter>
              <Button variant="ghost" onClick={onClose}>
                Cancelar
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  f.actions.deleteCategory(category.id, moveTo);
                  toast.success("Categoria apagada");
                  onClose();
                }}
              >
                Apagar
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/* ---------- Seus dados ---------- */

export function DataSection() {
  const f = useFinance();
  if (!f) return null;
  const { data, now } = f;

  const backup = () => {
    const payload = { app: "Aurum", versao: 1, geradoEm: new Date().toISOString(), dados: data };
    download(JSON.stringify(payload, null, 2), `aurum-backup-${today()}.json`, "application/json");
    toast.success("Backup baixado", { description: "Guarde o arquivo num lugar seguro: ele tem todos os seus números." });
  };
  const sheet = () => {
    const first = firstDataMonth(data) ?? { y: now.getFullYear(), m: now.getMonth() };
    const lastTx = data.transactions.reduce((a, t) => (t.date > a ? t.date : a), now);
    const months = [];
    for (let d = new Date(first.y, first.m, 1); d <= lastTx; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) months.push({ y: d.getFullYear(), m: d.getMonth() });
    download(transactionsCsv(data, months), `aurum-todos-os-lancamentos-${today()}.csv`, "text/csv;charset=utf-8");
    toast.success("Planilha baixada", { description: "Abre no Excel ou no Google Planilhas." });
  };

  return (
    <SettingsCard id="dados" icon={Download} title="Seus dados" description="Uma cópia de tudo, para guardar ou abrir em outro programa.">
      <div className="grid gap-2 sm:grid-cols-2">
        <button type="button" onClick={backup} className="flex items-start gap-3 rounded-2xl border p-3 text-left transition-colors hover:bg-muted">
          <Download className="mt-0.5 size-4 shrink-0 text-primary" />
          <span>
            <span className="block text-sm font-medium">Baixar backup completo</span>
            <span className="block text-xs text-muted-foreground">Contas, cartões, lançamentos, metas, divisões… num arquivo só.</span>
          </span>
        </button>
        <button type="button" onClick={sheet} className="flex items-start gap-3 rounded-2xl border p-3 text-left transition-colors hover:bg-muted">
          <FileSpreadsheet className="mt-0.5 size-4 shrink-0 text-primary" />
          <span>
            <span className="block text-sm font-medium">Planilha de todos os lançamentos</span>
            <span className="block text-xs text-muted-foreground">Do primeiro ao último, para abrir no Excel.</span>
          </span>
        </button>
      </div>
    </SettingsCard>
  );
}

/* ---------- Demonstração ---------- */

export function DemoSection() {
  const { resetDemo } = useFinanceStore();
  return (
    <SettingsCard id="exemplo" icon={FlaskConical} title="Demonstração" description="Os dados são fictícios e ficam só na memória desta página.">
      <Button
        variant="outline"
        className="w-fit gap-1.5"
        onClick={() => {
          resetDemo();
          toast.success("Demonstração recomeçada");
        }}
      >
        <RotateCcw className="size-4" /> Recomeçar a demonstração
      </Button>
    </SettingsCard>
  );
}
