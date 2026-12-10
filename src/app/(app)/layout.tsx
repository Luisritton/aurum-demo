import { AppShell } from "@/components/shell/app-shell";

/** Páginas do app: com menu lateral, cabeçalho e barra do celular. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
