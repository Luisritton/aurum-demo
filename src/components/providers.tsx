"use client";

import { ThemeProvider } from "next-themes";

import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppStateProvider } from "@/lib/app-state";
import { FinanceProvider } from "@/lib/finance/store";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
      <AppStateProvider>
        <FinanceProvider>
          <TooltipProvider delay={300}>
            {children}
            <Toaster position="top-center" />
          </TooltipProvider>
        </FinanceProvider>
      </AppStateProvider>
    </ThemeProvider>
  );
}
