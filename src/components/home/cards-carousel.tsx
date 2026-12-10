"use client";

import * as React from "react";
import Link from "next/link";
import { CalendarCheck2, CalendarClock, ChevronLeft, ChevronRight, ShoppingCart } from "lucide-react";

import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { categoryById } from "@/lib/categories";
import type { CardSummary } from "@/lib/finance/calc";
import { cn } from "@/lib/utils";
import { CreditCardArt } from "./credit-card-art";

const shortDate = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "");
const inDays = (n: number) => (n === 0 ? "hoje" : n === 1 ? "amanhã" : `em ${n} dias`);

function LimitBar({ used, limit, pct }: { used: number; limit: number; pct: number }) {
  return (
    <div>
      <div className="flex items-end justify-between gap-2">
        <div>
          <p className="text-xs text-muted-foreground">Limite livre</p>
          <Money value={limit - used} className="cn-font-heading text-2xl font-semibold" />
        </div>
        <p className="text-right text-xs text-muted-foreground">
          usado <Money value={used} className="font-medium text-foreground" />
          <br />
          de <Money value={limit} className="font-medium text-foreground" />
        </p>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
        <div
          className={cn("h-full rounded-full transition-[width] duration-700", pct > 80 ? "bg-expense" : "bg-gold-gradient")}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{Math.round(pct)}% do limite usado</p>
    </div>
  );
}

function DateTile({ icon: Icon, label, date, hint, highlight }: { icon: typeof CalendarClock; label: string; date: string; hint: string; highlight?: boolean }) {
  return (
    <div className={cn("rounded-2xl border p-3", highlight && "border-primary/30 bg-accent/50")}>
      <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <Icon className="size-3.5" /> {label}
      </p>
      <p className="mt-1 text-sm font-semibold">{date}</p>
      <p className="text-[11px] text-muted-foreground">{hint}</p>
    </div>
  );
}

function CardSlide({ s }: { s: CardSummary }) {
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-5 sm:grid-cols-[minmax(0,15rem)_1fr] sm:items-center">
        <CreditCardArt card={s.card} className="mx-auto max-w-[17rem] sm:max-w-none" />
        <div className="flex flex-col gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm font-semibold">{s.card.name}</p>
              <p className="text-xs text-muted-foreground">
                Fatura aberta: <Money value={s.openBill.amount} className="font-medium text-foreground" />
              </p>
            </div>
            <Link href={`/cartoes/${s.card.id}`} className="flex shrink-0 items-center gap-0.5 text-xs font-medium text-primary hover:underline">
              Ver faturas <ChevronRight className="size-3.5" />
            </Link>
          </div>
          <LimitBar used={s.used} limit={s.card.limit} pct={s.usedPct} />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <DateTile icon={CalendarClock} label="Fecha" date={shortDate(s.nextClosing)} hint={inDays(s.daysToClosing)} />
        <DateTile
          icon={CalendarCheck2}
          label="Vence"
          date={shortDate(s.nextBill.due)}
          hint={inDays(s.nextBill.daysToDue)}
          highlight={s.nextBill.daysToDue <= 5}
        />
        <DateTile icon={ShoppingCart} label="Melhor dia" date={`Dia ${s.bestDay}`} hint="para comprar" />
      </div>

      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">Últimos gastos</p>
        <ul className="flex flex-col">
          {s.recent.map((t) => {
            const cat = categoryById(t.categoryId);
            const Icon = cat.icon;
            return (
              <li key={t.id} className="flex items-center gap-3 border-b border-border/60 py-2 last:border-0">
                <span className="grid size-7 shrink-0 place-items-center rounded-lg" style={{ background: `color-mix(in oklch, ${cat.color} 18%, transparent)`, color: cat.color }}>
                  <Icon className="size-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">
                    {t.description}
                    {t.installments && t.installments > 1 && <span className="text-muted-foreground"> · {t.installments}x</span>}
                  </p>
                  <p className="text-[11px] text-muted-foreground">{t.date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}</p>
                </div>
                <Money value={t.amount} className="text-sm font-medium" />
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function AllCardsSlide({ summaries }: { summaries: CardSummary[] }) {
  const limit = summaries.reduce((s, x) => s + x.card.limit, 0);
  const used = summaries.reduce((s, x) => s + x.used, 0);
  const next = [...summaries].sort((a, b) => a.nextBill.due.getTime() - b.nextBill.due.getTime());
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-5 sm:grid-cols-[minmax(0,15rem)_1fr] sm:items-center">
        {/* Cartões empilhados */}
        <div className="relative mx-auto w-full max-w-[17rem] sm:max-w-none" style={{ paddingBottom: `${(summaries.length - 1) * 34}%` }}>
          {summaries.map((s, i) => (
            <div
              key={s.card.id}
              className={cn("transition-transform duration-300", i > 0 && "absolute inset-x-0")}
              style={{ top: i > 0 ? `${i * 34}%` : undefined, zIndex: i, transform: `translateX(${i * 6}%) rotate(${i % 2 ? 3 : -3}deg)` }}
            >
              <CreditCardArt card={s.card} />
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-4">
          <div>
            <p className="text-sm font-semibold">Todos os cartões</p>
            <p className="text-xs text-muted-foreground">{summaries.length} cartões somados</p>
          </div>
          <LimitBar used={used} limit={limit} pct={Math.min(100, (used / limit) * 100)} />
        </div>
      </div>

      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">Próximas faturas</p>
        <ul className="flex flex-col gap-2">
          {next.map((s) => (
            <li key={s.card.id} className="flex items-center gap-3 rounded-2xl border p-3">
              <div className="w-12 shrink-0">
                <CreditCardArt card={s.card} className="rounded-[4px] shadow-none" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{s.card.name}</p>
                <p className="text-[11px] text-muted-foreground">
                  {s.nextBill.closed ? "Fechada" : "Aberta"} · vence {shortDate(s.nextBill.due)} ({inDays(s.nextBill.daysToDue)})
                </p>
              </div>
              <Money value={s.nextBill.amount} className="text-sm font-semibold" />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Carrossel: arraste para o lado (mouse ou dedo), use as setas ou as bolinhas. */
export function CardsCarousel({ summaries }: { summaries: CardSummary[] }) {
  if (summaries.length === 0) {
    return (
      <section className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-3xl border border-dashed bg-card p-6 text-center shadow-sm">
        <p className="cn-font-heading text-base font-semibold">Nenhum cartão cadastrado</p>
        <p className="max-w-xs text-sm text-muted-foreground">Cadastre seus cartões para ver limite, faturas e datas aqui.</p>
        <Link href="/cartoes" className="text-sm font-medium text-primary hover:underline">
          Cadastrar cartão →
        </Link>
      </section>
    );
  }
  return <Carousel summaries={summaries} />;
}

function Carousel({ summaries }: { summaries: CardSummary[] }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [index, setIndex] = React.useState(0);
  const drag = React.useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const [dragging, setDragging] = React.useState(false);
  const slides = [{ key: "all", label: "Todos" }, ...summaries.map((s) => ({ key: s.card.id, label: s.card.name }))];

  const goTo = (i: number) => {
    const el = ref.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(slides.length - 1, i));
    el.scrollTo({ left: clamped * el.clientWidth, behavior: "smooth" });
  };

  const onScroll = () => {
    const el = ref.current;
    if (el) setIndex(Math.round(el.scrollLeft / el.clientWidth));
  };

  // Arrastar com o mouse (no celular o próprio navegador já arrasta).
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || !ref.current) return;
    drag.current = { x: e.clientX, left: ref.current.scrollLeft, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || !ref.current) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) > 5) {
      d.moved = true;
      setDragging(true);
      ref.current.setPointerCapture(e.pointerId);
    }
    if (d.moved) ref.current.scrollLeft = d.left - dx;
  };
  const endDrag = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved || !ref.current) return;
    setDragging(false);
    const dx = e.clientX - d.x;
    const start = Math.round(d.left / ref.current.clientWidth);
    goTo(Math.abs(dx) > ref.current.clientWidth * 0.15 ? start + (dx < 0 ? 1 : -1) : start);
  };

  return (
    <section className="flex min-w-0 flex-col rounded-3xl border bg-card p-5 shadow-sm sm:p-6">
      <header className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="cn-font-heading text-base font-semibold">Meus cartões</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">Arraste para o lado para trocar de cartão</p>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon-sm" className="rounded-full" aria-label="Cartão anterior" disabled={index === 0} onClick={() => goTo(index - 1)}>
            <ChevronLeft />
          </Button>
          <Button variant="outline" size="icon-sm" className="rounded-full" aria-label="Próximo cartão" disabled={index === slides.length - 1} onClick={() => goTo(index + 1)}>
            <ChevronRight />
          </Button>
        </div>
      </header>

      <div className="mb-4 flex gap-1.5" role="tablist" aria-label="Cartões">
        {slides.map((s, i) => (
          <button
            key={s.key}
            type="button"
            role="tab"
            aria-selected={i === index}
            onClick={() => goTo(i)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              i === index ? "border-primary/40 bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div
        ref={ref}
        onScroll={onScroll}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        className={cn(
          "flex overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          dragging ? "cursor-grabbing select-none" : "cursor-grab snap-x snap-mandatory",
        )}
      >
        <div className="w-full shrink-0 snap-start pr-1">
          <AllCardsSlide summaries={summaries} />
        </div>
        {summaries.map((s) => (
          <div key={s.card.id} className="w-full shrink-0 snap-start pr-1">
            <CardSlide s={s} />
          </div>
        ))}
      </div>

      <div className="mt-4 flex justify-center gap-1.5">
        {slides.map((s, i) => (
          <button
            key={s.key}
            type="button"
            aria-label={`Ir para ${s.label}`}
            onClick={() => goTo(i)}
            className={cn("h-1.5 rounded-full transition-all", i === index ? "w-6 bg-primary" : "w-1.5 bg-muted-foreground/30")}
          />
        ))}
      </div>
    </section>
  );
}
