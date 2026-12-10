"use client";

import * as React from "react";

import { useAppState } from "@/lib/app-state";
import { formatBRL } from "@/lib/format";
import { cn } from "@/lib/utils";

export type Series = { key: string; label: string; color: string; values: (number | null)[]; dashed?: boolean };

const PAD = { top: 12, right: 12, bottom: 28, left: 56 };

function niceTicks(min: number, max: number, count = 4) {
  if (max === min) max = min + 1;
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((s) => s * mag).find((s) => s >= raw) ?? raw;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const out: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}

const compact = (n: number) => {
  const a = Math.abs(n);
  const s = a >= 1000 ? `${(a / 1000).toLocaleString("pt-BR", { maximumFractionDigits: a >= 10000 ? 0 : 1 })} mil` : a.toLocaleString("pt-BR", { maximumFractionDigits: 0 });
  return `${n < 0 ? "−" : ""}R$ ${s}`;
};

function useWidth<T extends HTMLElement>() {
  const ref = React.useRef<T>(null);
  const [width, setWidth] = React.useState(0);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Legenda: sempre presente quando há mais de uma série. */
export function Legend({ series }: { series: { key: string; label: string; color: string; dashed?: boolean }[] }) {
  if (series.length < 2) return null;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
      {series.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5">
          <span className={cn("h-0.5 w-4 rounded-full", s.dashed && "opacity-60")} style={{ background: s.color }} />
          {s.label}
        </li>
      ))}
    </ul>
  );
}

/**
 * Gráfico mês a mês. Com 3 meses ou mais desenha linhas; com 1 ou 2, barras (linha com 2 pontos não diz muito).
 * `fillBetween` sombreia o espaço entre duas linhas (ex.: entradas acima dos gastos = sobra).
 */
export function TrendChart({
  labels,
  series,
  height = 220,
  fillBetween,
  onPick,
  activeIndex,
  ariaLabel,
}: {
  labels: string[];
  series: Series[];
  height?: number;
  fillBetween?: [string, string];
  onPick?: (i: number) => void;
  activeIndex?: number;
  ariaLabel: string;
}) {
  const { privacy } = useAppState();
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = React.useState<number | null>(null);
  const asBars = labels.length < 3;
  const all = series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  const ticks = niceTicks(Math.min(0, ...all), Math.max(0, ...all));
  const yMin = ticks[0];
  const yMax = ticks[ticks.length - 1];
  const w = Math.max(width, 200);
  const innerW = w - PAD.left - PAD.right;
  const innerH = height - PAD.top - PAD.bottom;
  const band = innerW / labels.length;
  const x = (i: number) => PAD.left + band * i + band / 2;
  const y = (v: number) => PAD.top + innerH - ((v - yMin) / (yMax - yMin)) * innerH;

  const path = (vals: (number | null)[]) => {
    let d = "";
    let pen = false;
    vals.forEach((v, i) => {
      if (v === null) {
        pen = false;
        return;
      }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };

  // Sombreado entre duas linhas: na cor da 1ª onde ela está acima (sobrou), na cor da 2ª onde está abaixo (faltou).
  const clipId = React.useId().replace(/:/g, "");
  const between = (() => {
    if (!fillBetween || asBars) return null;
    const a = series.find((s) => s.key === fillBetween[0]);
    const b = series.find((s) => s.key === fillBetween[1]);
    if (!a || !b) return null;
    const pts = labels.map((_, i) => i).filter((i) => a.values[i] !== null && b.values[i] !== null);
    if (pts.length < 2) return null;
    const line = (s: Series) => pts.map((i) => `${x(i).toFixed(1)},${y(s.values[i]!).toFixed(1)}`).join("L");
    const x0 = x(pts[0]).toFixed(1);
    const x1 = x(pts[pts.length - 1]).toFixed(1);
    const bottom = (PAD.top + innerH).toFixed(1);
    const top = PAD.top.toFixed(1);
    const under = (s: Series) => `M${line(s)}L${x1},${bottom}L${x0},${bottom}Z`;
    const above = (s: Series) => `M${line(s)}L${x1},${top}L${x0},${top}Z`;
    return { a, b, under, above };
  })();

  const pointer = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * w;
    const i = Math.floor((px - PAD.left) / band);
    setHover(i >= 0 && i < labels.length ? i : null);
  };

  const barW = Math.min(28, (band * 0.7) / Math.max(1, series.length));
  const tip = hover ?? null;

  return (
    <div ref={ref} className="relative w-full">
      {width > 0 && (
        <svg
          viewBox={`0 0 ${w} ${height}`}
          width="100%"
          height={height}
          role="img"
          aria-label={ariaLabel}
          onPointerMove={pointer}
          onPointerLeave={() => setHover(null)}
          onClick={() => tip !== null && onPick?.(tip)}
          className={cn("touch-pan-y select-none", onPick && "cursor-pointer")}
        >
          {/* Grade e eixo */}
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={w - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeWidth={t === 0 ? 1.25 : 1} strokeDasharray={t === 0 ? undefined : "2 4"} />
              <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[10px]">
                {privacy ? "•••" : compact(t)}
              </text>
            </g>
          ))}
          {labels.map((l, i) => (
            <text
              key={l + i}
              x={x(i)}
              y={height - 8}
              textAnchor="middle"
              className={cn("text-[10px]", i === activeIndex ? "fill-primary font-semibold" : "fill-muted-foreground")}
            >
              {l}
            </text>
          ))}
          {/* Faixa do mês sob o dedo/mouse */}
          {tip !== null && <rect x={PAD.left + band * tip} y={PAD.top} width={band} height={innerH} fill="var(--foreground)" opacity={0.04} rx={6} />}

          {asBars ? (
            series.map((s, si) =>
              s.values.map((v, i) =>
                v === null ? null : (
                  <rect
                    key={`${s.key}-${i}`}
                    x={x(i) - (barW * series.length + 2 * (series.length - 1)) / 2 + si * (barW + 2)}
                    y={Math.min(y(v), y(0))}
                    width={barW}
                    height={Math.max(1, Math.abs(y(v) - y(0)))}
                    rx={4}
                    fill={s.color}
                    opacity={tip === null || tip === i ? 1 : 0.45}
                  />
                ),
              ),
            )
          ) : (
            <>
              {between && (
                <>
                  <defs>
                    <clipPath id={`${clipId}-a`}>
                      <path d={between.above(between.b)} />
                    </clipPath>
                    <clipPath id={`${clipId}-b`}>
                      <path d={between.above(between.a)} />
                    </clipPath>
                  </defs>
                  <path d={between.under(between.a)} fill={between.a.color} opacity={0.14} clipPath={`url(#${clipId}-a)`} />
                  <path d={between.under(between.b)} fill={between.b.color} opacity={0.14} clipPath={`url(#${clipId}-b)`} />
                </>
              )}
              {series.map((s) => (
                <path
                  key={s.key}
                  d={path(s.values)}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  strokeDasharray={s.dashed ? "5 5" : undefined}
                />
              ))}
              {tip !== null && <line x1={x(tip)} x2={x(tip)} y1={PAD.top} y2={PAD.top + innerH} stroke="var(--muted-foreground)" strokeWidth={1} opacity={0.5} />}
              {series.map((s) =>
                s.values.map((v, i) =>
                  v === null ? null : (
                    <circle
                      key={`${s.key}-${i}`}
                      cx={x(i)}
                      cy={y(v)}
                      r={tip === i ? 5 : 3.5}
                      fill={s.color}
                      stroke="var(--card)"
                      strokeWidth={2}
                    />
                  ),
                ),
              )}
            </>
          )}
        </svg>
      )}
      {!width && <div style={{ height }} />}

      {/* Dica com os valores do mês */}
      {tip !== null && width > 0 && (
        <div
          className="pointer-events-none absolute top-1 z-10 min-w-36 rounded-xl border bg-popover px-3 py-2 text-xs shadow-lg"
          style={x(tip) > w / 2 ? { right: w - x(tip) + 12 } : { left: x(tip) + 12 }}
        >
          <p className="mb-1 font-semibold">{labels[tip]}</p>
          {series.map((s) =>
            s.values[tip] === null ? null : (
              <p key={s.key} className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <span className="size-2 rounded-full" style={{ background: s.color }} />
                  {s.label}
                </span>
                <span className="font-medium tabular-nums">{privacy ? "R$ •••" : formatBRL(s.values[tip]!)}</span>
              </p>
            ),
          )}
        </div>
      )}
    </div>
  );
}

/** Lista com barra horizontal (rankings). */
export function BarList({
  items,
  onPick,
  max,
}: {
  items: { key: string; label: string; value: number; color?: string; meta?: string; icon?: React.ReactNode }[];
  onPick?: (key: string) => void;
  max?: number;
}) {
  const { privacy } = useAppState();
  const top = max ?? Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((it) => {
        const body = (
          <>
            <div className="flex items-center gap-2 text-sm">
              {it.icon}
              <span className="min-w-0 flex-1 truncate">{it.label}</span>
              {it.meta && <span className="shrink-0 text-xs text-muted-foreground">{it.meta}</span>}
              <span className="shrink-0 font-medium tabular-nums">{privacy ? "R$ •••" : formatBRL(it.value)}</span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${(it.value / top) * 100}%`, background: it.color ?? "var(--primary)" }} />
            </div>
          </>
        );
        return (
          <li key={it.key}>
            {onPick ? (
              <button type="button" onClick={() => onPick(it.key)} className="w-full rounded-lg text-left transition-opacity hover:opacity-80">
                {body}
              </button>
            ) : (
              body
            )}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Barras empilhadas mês a mês (ex.: parcelas por cartão). Cada grupo tem uma cor fixa;
 * 2px de espaço entre os pedaços; dica com os valores do mês.
 */
export function StackedBars({
  labels,
  groups,
  values,
  height = 220,
  onPick,
  activeIndex,
  tipExtra,
  ariaLabel,
}: {
  labels: string[];
  groups: { key: string; label: string; color: string }[];
  /** Um registro por mês: grupo → valor. */
  values: Record<string, number>[];
  height?: number;
  onPick?: (i: number) => void;
  activeIndex?: number;
  tipExtra?: (i: number) => React.ReactNode;
  ariaLabel: string;
}) {
  const { privacy } = useAppState();
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = React.useState<number | null>(null);
  const totals = values.map((v) => groups.reduce((s, g) => s + (v[g.key] ?? 0), 0));
  const ticks = niceTicks(0, Math.max(1, ...totals));
  const yMax = ticks[ticks.length - 1];
  const w = Math.max(width, 200);
  const innerW = w - PAD.left - PAD.right;
  const innerH = height - PAD.top - PAD.bottom;
  const band = innerW / Math.max(1, labels.length);
  const barW = Math.max(4, Math.min(36, band * 0.62));
  const x = (i: number) => PAD.left + band * i + band / 2;
  const y = (v: number) => PAD.top + innerH - (v / yMax) * innerH;
  // Com muitos meses, mostra só alguns rótulos para não encavalar.
  const every = Math.max(1, Math.ceil(34 / band));

  const pointer = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * w;
    const i = Math.floor((px - PAD.left) / band);
    setHover(i >= 0 && i < labels.length ? i : null);
  };
  const tip = hover;

  return (
    <div ref={ref} className="relative w-full">
      {width > 0 ? (
        <svg
          viewBox={`0 0 ${w} ${height}`}
          width="100%"
          height={height}
          role="img"
          aria-label={ariaLabel}
          onPointerMove={pointer}
          onPointerLeave={() => setHover(null)}
          onClick={() => tip !== null && onPick?.(tip)}
          className={cn("touch-pan-y select-none", onPick && "cursor-pointer")}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={w - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeWidth={t === 0 ? 1.25 : 1} strokeDasharray={t === 0 ? undefined : "2 4"} />
              <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[10px]">
                {privacy ? "•••" : compact(t)}
              </text>
            </g>
          ))}
          {labels.map((l, i) =>
            i % every === 0 || i === activeIndex ? (
              <text
                key={l + i}
                x={x(i)}
                y={height - 8}
                textAnchor="middle"
                className={cn("text-[10px]", i === activeIndex ? "fill-primary font-semibold" : "fill-muted-foreground")}
              >
                {l}
              </text>
            ) : null,
          )}
          {(tip ?? activeIndex) !== undefined && (tip ?? activeIndex) !== null && (
            <rect x={PAD.left + band * (tip ?? activeIndex!)} y={PAD.top} width={band} height={innerH} fill="var(--foreground)" opacity={0.04} rx={6} />
          )}
          {values.map((v, i) => {
            let acc = 0;
            const segs = groups.filter((g) => (v[g.key] ?? 0) > 0);
            return (
              <g key={i} opacity={tip === null || tip === i ? 1 : 0.5}>
                {segs.map((g, k) => {
                  const val = v[g.key];
                  const top = y(acc + val);
                  const bottom = y(acc);
                  acc += val;
                  const gap = k > 0 ? 2 : 0;
                  const h = Math.max(1, bottom - top - gap);
                  return <rect key={g.key} x={x(i) - barW / 2} y={top} width={barW} height={h} rx={k === segs.length - 1 ? 4 : 1.5} fill={g.color} />;
                })}
              </g>
            );
          })}
        </svg>
      ) : (
        <div style={{ height }} />
      )}

      {tip !== null && width > 0 && (
        <div
          className="pointer-events-none absolute top-1 z-10 min-w-40 rounded-xl border bg-popover px-3 py-2 text-xs shadow-lg"
          style={x(tip) > w / 2 ? { right: w - x(tip) + 12 } : { left: x(tip) + 12 }}
        >
          <p className="mb-1 font-semibold">{labels[tip]}</p>
          {groups.map((g) =>
            values[tip][g.key] ? (
              <p key={g.key} className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <span className="size-2 rounded-full" style={{ background: g.color }} />
                  {g.label}
                </span>
                <span className="font-medium tabular-nums">{privacy ? "R$ •••" : formatBRL(values[tip][g.key])}</span>
              </p>
            ) : null,
          )}
          <p className="mt-1 flex justify-between gap-3 border-t pt-1 font-semibold">
            <span>Total</span>
            <span className="tabular-nums">{privacy ? "R$ •••" : formatBRL(totals[tip])}</span>
          </p>
          {tipExtra?.(tip)}
        </div>
      )}
    </div>
  );
}
