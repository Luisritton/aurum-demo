import Link from "next/link";
import { FlaskConical } from "lucide-react";

/** Faixa dourada no topo: lembra que esta é a versão de demonstração. */
export function DemoBanner() {
  return (
    <div className="flex items-center justify-center gap-3 bg-gold-gradient px-4 py-2 text-center text-xs font-medium text-[oklch(0.22_0.03_70)] sm:text-sm">
      <FlaskConical className="size-4 shrink-0" />
      <span>
        Versão de demonstração: todos os dados são fictícios e nada é salvo.{" "}
        <Link href="/" className="underline underline-offset-2">
          About this demo
        </Link>
      </span>
    </div>
  );
}
