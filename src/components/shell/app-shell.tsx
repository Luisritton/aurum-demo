import { CalculatorHost } from "@/components/splits/calculator";
import { RefundHost } from "@/components/refunds/refund-dialog";
import { CommandMenu } from "./command-menu";
import { Header } from "./header";
import { MobileNav } from "./mobile-nav";
import { QuickAdd } from "./quick-add";
import { DemoBanner } from "./session-bits";
import { Sidebar } from "./sidebar";

/** Moldura do app: menu lateral (computador), cabeçalho, conteúdo e barra inferior (celular). */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <DemoBanner />
        <Header />
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 pt-6 pb-28 sm:px-6 lg:px-8 lg:pb-10">{children}</main>
      </div>
      <MobileNav />
      <CommandMenu />
      <QuickAdd />
      <CalculatorHost />
      <RefundHost />
    </div>
  );
}
