"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { Calculator, Eye, Moon, Plus } from "lucide-react";

import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { openCalculator } from "@/components/splits/calculator";
import { useAppState } from "@/lib/app-state";
import { ALL_NAV_ITEMS } from "@/lib/nav";

const isTyping = (e: KeyboardEvent) => {
  const el = e.target as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
};

/** Busca global (Ctrl+K) e atalhos de teclado do app. */
export function CommandMenu() {
  const router = useRouter();
  const { commandOpen, setCommandOpen, setQuickAddOpen, togglePrivacy, quickAddOpen } = useAppState();
  const { resolvedTheme, setTheme } = useTheme();

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen(!commandOpen);
        return;
      }
      if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey || commandOpen || quickAddOpen) return;
      if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        setQuickAddOpen(true);
      }
      if (e.key.toLowerCase() === "p") togglePrivacy();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [commandOpen, quickAddOpen, setCommandOpen, setQuickAddOpen, togglePrivacy]);

  const run = (fn: () => void) => {
    setCommandOpen(false);
    fn();
  };

  return (
    <CommandDialog open={commandOpen} onOpenChange={setCommandOpen} title="Buscar" description="Busque telas e ações">
      <Command>
      <CommandInput placeholder="Buscar telas, ações… (lançamentos entram em breve)" />
      <CommandList>
        <CommandEmpty>Nada encontrado.</CommandEmpty>
        <CommandGroup heading="Ações">
          <CommandItem onSelect={() => run(() => setQuickAddOpen(true))}>
            <Plus /> Novo lançamento <CommandShortcut>N</CommandShortcut>
          </CommandItem>
          <CommandItem value="calculadora dividir conta restaurante bar" onSelect={() => run(openCalculator)}>
            <Calculator /> Calculadora de divisão
          </CommandItem>
          <CommandItem onSelect={() => run(togglePrivacy)}>
            <Eye /> Mostrar ou esconder valores <CommandShortcut>P</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => run(() => setTheme(resolvedTheme === "dark" ? "light" : "dark"))}>
            <Moon /> Alternar tema claro e escuro
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Ir para">
          {ALL_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <CommandItem key={item.href} value={`${item.label} ${item.description}`} onSelect={() => run(() => router.push(item.href))}>
                <Icon /> {item.label}
              </CommandItem>
            );
          })}
        </CommandGroup>
      </CommandList>
      </Command>
    </CommandDialog>
  );
}
