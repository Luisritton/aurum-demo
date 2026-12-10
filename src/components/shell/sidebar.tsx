"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { PanelLeftClose, PanelLeftOpen, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAppState } from "@/lib/app-state";
import { NAV_GROUPS, SETTINGS_ITEM, type NavItem } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

function SidebarLink({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const pathname = usePathname();
  const active = isActive(pathname, item.href);
  const Icon = item.icon;

  const link = (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group/link relative flex h-9 items-center gap-3 rounded-lg px-2.5 text-sm font-medium transition-colors",
        active
          ? "text-sidebar-accent-foreground"
          : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
        collapsed && "justify-center px-0",
      )}
    >
      {active && (
        <motion.span
          layoutId="sidebar-active"
          className="absolute inset-0 rounded-lg bg-sidebar-accent"
          transition={{ type: "spring", stiffness: 500, damping: 40 }}
        >
          <span className="absolute top-1/2 left-0 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-primary" />
        </motion.span>
      )}
      <Icon className={cn("relative size-[18px] shrink-0", active && "text-primary")} />
      {!collapsed && <span className="relative truncate">{item.label}</span>}
    </Link>
  );

  if (!collapsed) return link;
  return (
    <Tooltip>
      <TooltipTrigger render={link} />
      <TooltipContent side="right">{item.label}</TooltipContent>
    </Tooltip>
  );
}

export function Sidebar() {
  const { sidebarCollapsed: collapsed, toggleSidebar, setQuickAddOpen } = useAppState();

  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-sidebar-border bg-sidebar/80 backdrop-blur-xl transition-[width] duration-300 ease-out lg:flex",
        collapsed ? "w-[72px]" : "w-64",
      )}
    >
      <div className={cn("flex h-16 items-center px-4", collapsed && "justify-center px-0")}>
        <Logo collapsed={collapsed} />
      </div>

      <div className={cn("px-3 pb-2", collapsed && "px-3")}>
        <Button
          onClick={() => setQuickAddOpen(true)}
          className={cn(
            "h-9 w-full bg-gold-gradient font-semibold text-primary-foreground shadow-[0_6px_20px_-8px] shadow-gold-500/60 hover:opacity-95 dark:text-[oklch(0.2_0.03_70)]",
            collapsed ? "px-0" : "justify-start gap-2 px-3",
          )}
          aria-label="Novo lançamento"
        >
          <Plus className="size-4" />
          {!collapsed && (
            <>
              <span>Novo lançamento</span>
              <Kbd className="ml-auto bg-black/10 text-current">N</Kbd>
            </>
          )}
        </Button>
      </div>

      <nav className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-3">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="flex flex-col gap-0.5">
            {!collapsed ? (
              <p className="px-2.5 pb-1.5 text-[11px] font-medium tracking-wider text-muted-foreground/70 uppercase">
                {group.label}
              </p>
            ) : (
              <div className="mx-auto mb-1.5 h-px w-6 bg-sidebar-border" />
            )}
            {group.items.map((item) => (
              <SidebarLink key={item.href} item={item} collapsed={collapsed} />
            ))}
          </div>
        ))}
      </nav>

      <div className="flex flex-col gap-1 border-t border-sidebar-border p-3">
        <SidebarLink item={SETTINGS_ITEM} collapsed={collapsed} />
        <Button
          variant="ghost"
          onClick={toggleSidebar}
          className={cn("h-9 text-muted-foreground", collapsed ? "px-0" : "justify-start gap-3 px-2.5")}
          aria-label={collapsed ? "Expandir menu" : "Recolher menu"}
        >
          {collapsed ? <PanelLeftOpen className="size-[18px]" /> : <PanelLeftClose className="size-[18px]" />}
          {!collapsed && <span className="text-sm">Recolher menu</span>}
        </Button>
      </div>
    </aside>
  );
}
