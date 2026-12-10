"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import * as React from "react";
import { Bell, ChevronLeft, ChevronRight, Eye, EyeOff, RotateCcw, Moon, Search, Sun, UserRound, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Kbd } from "@/components/ui/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAppState } from "@/lib/app-state";
import { useFinanceStore } from "@/lib/finance/store";
import { formatMonth, greeting } from "@/lib/format";
import { findNavItem } from "@/lib/nav";
import { buildAlerts } from "@/lib/finance/alerts";
import { useFinance } from "@/lib/finance/use-finance";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";


function IconButton({ label, shortcut, children, onClick, className }: {
  label: string;
  shortcut?: string;
  children: React.ReactNode;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button variant="ghost" size="icon" aria-label={label} onClick={onClick} className={cn("size-9 rounded-full text-muted-foreground hover:text-foreground", className)}>
            {children}
          </Button>
        }
      />
      <TooltipContent side="bottom">
        {label}
        {shortcut && <Kbd>{shortcut}</Kbd>}
      </TooltipContent>
    </Tooltip>
  );
}

function MonthSwitcher() {
  const { now, month, shiftMonth, resetMonth } = useAppState();
  const isCurrent = !!month && !!now && month.getMonth() === now.getMonth() && month.getFullYear() === now.getFullYear();

  return (
    <div className="flex items-center rounded-full border bg-card/60 p-0.5 shadow-xs">
      <Button variant="ghost" size="icon-sm" className="rounded-full" aria-label="Mês anterior" onClick={() => shiftMonth(-1)}>
        <ChevronLeft />
      </Button>
      <button
        type="button"
        onClick={resetMonth}
        title={isCurrent ? undefined : "Voltar para o mês atual"}
        className={cn("min-w-[9.5rem] px-1 text-center text-sm font-medium", !isCurrent && month && "text-primary")}
      >
        {month ? formatMonth(month) : " "}
      </button>
      <Button variant="ghost" size="icon-sm" className="rounded-full" aria-label="Próximo mês" onClick={() => shiftMonth(1)}>
        <ChevronRight />
      </Button>
    </div>
  );
}

/* Alertas vistos e dispensados (neste aparelho). */
const SEEN_KEY = "aurum:alertas-vistos";
const DISMISSED_KEY = "aurum:alertas-dispensados";
const IDS_EVENT = "aurum:alertas";
const readIds = (key: string) => {
  try {
    return localStorage.getItem(key) ?? "[]";
  } catch {
    return "[]";
  }
};
const writeIds = (key: string, ids: string[]) => {
  try {
    // Guarda só os mais recentes, para a lista não crescer para sempre.
    localStorage.setItem(key, JSON.stringify([...new Set(ids)].slice(-300)));
  } catch {
    /* sem armazenamento */
  }
  window.dispatchEvent(new Event(IDS_EVENT));
};
function useIds(key: string) {
  const raw = React.useSyncExternalStore(
    (cb) => {
      window.addEventListener(IDS_EVENT, cb);
      window.addEventListener("storage", cb);
      return () => {
        window.removeEventListener(IDS_EVENT, cb);
        window.removeEventListener("storage", cb);
      };
    },
    () => readIds(key),
    () => "[]",
  );
  return React.useMemo(() => new Set<string>(JSON.parse(raw)), [raw]);
}

function AlertsMenu() {
  const toneClass = { danger: "bg-expense", warning: "bg-warning", info: "bg-primary" };
  const router = useRouter();
  const f = useFinance();
  const seen = useIds(SEEN_KEY);
  const dismissed = useIds(DISMISSED_KEY);
  // Novos nesta abertura do sino (ficam destacados enquanto a lista está aberta).
  const [fresh, setFresh] = React.useState<Set<string>>(new Set());
  const alerts = (f ? buildAlerts(f.data, f.now) : []).filter((a) => !dismissed.has(a.id));
  const unseen = alerts.filter((a) => !seen.has(a.id));
  const urgent = unseen.some((a) => a.tone === "danger");
  const dismiss = (ids: string[]) => writeIds(DISMISSED_KEY, [...dismissed, ...ids]);
  return (
    <DropdownMenu
      onOpenChange={(open) => {
        // Abriu o sino: tudo o que está na lista conta como visto (o número some).
        if (open) {
          setFresh(new Set(unseen.map((a) => a.id)));
          if (unseen.length) writeIds(SEEN_KEY, [...seen, ...unseen.map((a) => a.id)]);
        }
      }}
    >
      <Tooltip>
        <TooltipTrigger
          render={
            <DropdownMenuTrigger
              render={
                <Button variant="ghost" size="icon" aria-label="Alertas" className="relative size-9 rounded-full text-muted-foreground hover:text-foreground">
                  <Bell />
                  {unseen.length > 0 && (
                    <span className={cn("absolute top-1.5 right-1.5 grid size-4 place-items-center rounded-full text-[10px] font-bold", urgent ? "bg-expense text-white" : "bg-primary text-primary-foreground")}>
                      {unseen.length}
                    </span>
                  )}
                </Button>
              }
            />
          }
        />
        <TooltipContent side="bottom">Alertas</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between px-3 py-2.5">
          <span className="text-sm font-semibold">Alertas</span>
          {alerts.length > 0 ? (
            <button type="button" onClick={() => dismiss(alerts.map((a) => a.id))} className="text-xs font-medium text-primary hover:underline">
              Limpar todos
            </button>
          ) : (
            <span className="text-xs text-muted-foreground">nenhum</span>
          )}
        </div>
        <DropdownMenuSeparator className="m-0" />
        <div className="p-1">
          {alerts.length === 0 && <p className="px-3 py-6 text-center text-sm text-muted-foreground">Tudo em dia por aqui. ✓</p>}
          {alerts.map((a) => (
            <DropdownMenuItem key={a.id} className={cn("items-start gap-3 py-2.5", !fresh.has(a.id) && "opacity-60")} onClick={() => a.href && router.push(a.href)}>
              <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", toneClass[a.tone])} />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-sm leading-snug font-medium">{a.title}</span>
                <span className="text-xs text-muted-foreground">{a.detail}</span>
              </div>
              <span className="shrink-0 text-[11px] text-muted-foreground">{a.when}</span>
              <button
                type="button"
                aria-label="Dispensar alerta"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  dismiss([a.id]);
                }}
                className="-mt-0.5 -mr-1 grid size-6 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            </DropdownMenuItem>
          ))}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function UserMenu({ name }: { name: string }) {
  const { resetDemo } = useFinanceStore();
  const router = useRouter();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button type="button" aria-label="Minha conta" className="grid size-9 place-items-center rounded-full bg-gold-gradient text-sm font-semibold text-[oklch(0.22_0.03_70)] ring-2 ring-background transition-transform hover:scale-105">
            {name.charAt(0).toUpperCase() || "?"}
          </button>
        }
      />
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            <div className="text-sm font-medium text-foreground">{name}</div>
            <div className="truncate text-xs font-normal">Versão de demonstração</div>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push("/configuracoes")}>
          <UserRound /> Ajustes
        </DropdownMenuItem>
        <DropdownMenuItem onClick={resetDemo}>
          <RotateCcw /> Recomeçar a demonstração
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function Header() {
  const pathname = usePathname();
  const item = findNavItem(pathname);
  const isHome = pathname === "/inicio";
  const { now, privacy, togglePrivacy, setCommandOpen } = useAppState();
  const { resolvedTheme, setTheme } = useTheme();
  const name = "Visitante";

  return (
    <header className="sticky top-0 z-30 border-b border-border/60 bg-background/75 backdrop-blur-xl">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
        <Logo collapsed className="lg:hidden" />

        <div className="min-w-0 flex-1">
          {isHome ? (
            <>
              <p className="hidden text-xs text-muted-foreground sm:block">{greeting(now)},</p>
              <h1 className="cn-font-heading truncate text-lg leading-tight font-semibold">{name}</h1>
            </>
          ) : (
            <>
              <p className="hidden truncate text-xs text-muted-foreground sm:block">{item?.description}</p>
              <h1 className="cn-font-heading truncate text-lg leading-tight font-semibold">{item?.label}</h1>
            </>
          )}
        </div>

        <div className="hidden md:block">
          <MonthSwitcher />
        </div>

        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          className="hidden h-9 w-56 items-center gap-2 rounded-full border bg-card/60 px-3 text-sm text-muted-foreground shadow-xs transition-colors hover:text-foreground xl:flex"
        >
          <Search className="size-4" />
          <span className="flex-1 text-left">Buscar…</span>
          <Kbd>Ctrl K</Kbd>
        </button>

        <div className="flex items-center gap-0.5">
          <IconButton label="Buscar" shortcut="Ctrl K" onClick={() => setCommandOpen(true)} className="xl:hidden">
            <Search />
          </IconButton>
          <IconButton label={privacy ? "Mostrar valores" : "Esconder valores"} onClick={togglePrivacy} className={cn(privacy && "text-primary")}>
            {privacy ? <EyeOff /> : <Eye />}
          </IconButton>
          <IconButton
            label="Alternar tema"
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            className="hidden sm:inline-flex"
          >
            <Sun className="hidden dark:block" />
            <Moon className="dark:hidden" />
          </IconButton>
          <AlertsMenu />
        </div>
        <UserMenu name={name || "Você"} />
      </div>

      <div className="flex justify-center border-t border-border/60 px-4 py-2 md:hidden">
        <MonthSwitcher />
      </div>
    </header>
  );
}
