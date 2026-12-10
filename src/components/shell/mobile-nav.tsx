"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { Menu, Moon, Plus, Sun } from "lucide-react";

import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useAppState } from "@/lib/app-state";
import { ALL_NAV_ITEMS, NAV_GROUPS, SETTINGS_ITEM } from "@/lib/nav";
import { cn } from "@/lib/utils";

const isActive = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

function Tab({ pathname, href, label, icon: Icon }: { pathname: string; href: string; label: string; icon: typeof Menu }) {
  const active = isActive(pathname, href);
  return (
    <Link href={href} className={cn("flex flex-1 flex-col items-center gap-1 py-2 text-[11px] font-medium", active ? "text-primary" : "text-muted-foreground")}>
      <Icon className="size-5" />
      {label}
    </Link>
  );
}

/** Barra inferior do celular: 4 atalhos + botão dourado de novo lançamento + "Mais". */
export function MobileNav() {
  const pathname = usePathname();
  const { setQuickAddOpen } = useAppState();
  const { resolvedTheme, setTheme } = useTheme();
  const [moreOpen, setMoreOpen] = React.useState(false);

  const main = ["/", "/lancamentos", "/cartoes"].map((h) => ALL_NAV_ITEMS.find((i) => i.href === h)!);
  const moreActive = !main.some((i) => isActive(pathname, i.href));

  return (
    <>
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border/60 bg-background/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        <div className="mx-auto flex max-w-md items-end px-2">
          <Tab pathname={pathname} href={main[0].href} label={main[0].label} icon={main[0].icon} />
          <Tab pathname={pathname} href={main[1].href} label={main[1].label} icon={main[1].icon} />
          <div className="flex flex-1 justify-center">
            <button
              type="button"
              aria-label="Novo lançamento"
              onClick={() => setQuickAddOpen(true)}
              className="-mt-5 grid size-14 place-items-center rounded-full bg-gold-gradient text-[oklch(0.22_0.03_70)] shadow-[0_8px_24px_-6px] shadow-gold-500/60 ring-4 ring-background transition-transform active:scale-95"
            >
              <Plus className="size-6" strokeWidth={2.5} />
            </button>
          </div>
          <Tab pathname={pathname} href={main[2].href} label={main[2].shortLabel ?? main[2].label} icon={main[2].icon} />
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={cn("flex flex-1 flex-col items-center gap-1 py-2 text-[11px] font-medium", moreActive ? "text-primary" : "text-muted-foreground")}
          >
            <Menu className="size-5" />
            Mais
          </button>
        </div>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="max-h-[85dvh] rounded-t-3xl pb-[calc(env(safe-area-inset-bottom)+1rem)]">
          <SheetHeader>
            <SheetTitle>Menu</SheetTitle>
          </SheetHeader>
          <div className="flex flex-col gap-4 overflow-y-auto px-4">
            {[...NAV_GROUPS, { label: "Conta", items: [SETTINGS_ITEM] }].map((g) => (
              <div key={g.label}>
                <p className="pb-2 text-[11px] font-medium tracking-wider text-muted-foreground uppercase">{g.label}</p>
                <div className="grid grid-cols-3 gap-2">
                  {g.items.map((item) => {
                    const Icon = item.icon;
                    const active = isActive(pathname, item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMoreOpen(false)}
                        className={cn(
                          "flex flex-col items-center gap-2 rounded-2xl border p-3 text-center text-xs font-medium",
                          active ? "border-primary/40 bg-accent text-accent-foreground" : "bg-card",
                        )}
                      >
                        <Icon className={cn("size-5", active && "text-primary")} />
                        {item.shortLabel ?? item.label}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
              className="flex items-center justify-center gap-2 rounded-2xl border bg-card p-3 text-sm font-medium"
            >
              {resolvedTheme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
              {resolvedTheme === "dark" ? "Usar tema claro" : "Usar tema escuro"}
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
