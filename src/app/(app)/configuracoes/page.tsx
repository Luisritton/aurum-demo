import type { Metadata } from "next";

import { AppearanceSection, CategoriesSection, DataSection, DemoSection } from "@/components/settings/settings-sections";
import { findNavItem } from "@/lib/nav";

const item = findNavItem("/configuracoes")!;

export const metadata: Metadata = { title: item.label };

const INDEX = [
  ["aparencia", "Aparência"],
  ["categorias", "Categorias"],
  ["dados", "Seus dados"],
  ["exemplo", "Demonstração"],
] as const;

export default function Page() {
  return (
    <div className="mx-auto flex w-full max-w-4xl gap-8">
      {/* Índice (computador) */}
      <nav aria-label="Seções" className="sticky top-24 hidden h-fit w-44 shrink-0 flex-col gap-1 lg:flex">
        {INDEX.map(([id, label]) => (
          <a key={id} href={`#${id}`} className="rounded-lg px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
            {label}
          </a>
        ))}
      </nav>
      <div className="flex min-w-0 flex-1 flex-col gap-5">
        <AppearanceSection />
        <CategoriesSection />
        <DataSection />
        <DemoSection />
      </div>
    </div>
  );
}
