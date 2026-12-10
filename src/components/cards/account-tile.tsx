import { Money } from "@/components/money";
import { bankGradient, bankTextColor } from "@/lib/finance/banks";
import type { Account } from "@/lib/finance/types";
import { cn } from "@/lib/utils";

const TYPE_SHORT = { corrente: "Corrente", poupanca: "Poupança", digital: "Carteira digital" } as const;

/** Minicartão colorido de uma conta (mesmo visual da tela inicial, um pouco maior). */
export function AccountTile({ account, className, children }: { account: Account; className?: string; children?: React.ReactNode }) {
  return (
    <div
      className={cn("relative overflow-hidden rounded-2xl p-4 shadow-[0_10px_24px_-14px_rgba(0,0,0,0.6)]", className)}
      style={{ background: bankGradient(account.bank, account.color), color: bankTextColor(account.bank) }}
    >
      <div className="pointer-events-none absolute -top-8 -right-8 size-24 rounded-full bg-white/10" />
      <div className="relative flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{account.name}</p>
          <p className="text-[11px] opacity-75">{TYPE_SHORT[account.type]}</p>
        </div>
        {children}
      </div>
      <p className="relative mt-5 text-[11px] opacity-75">Saldo</p>
      <Money value={account.balance} className="relative block text-xl font-semibold" />
    </div>
  );
}
