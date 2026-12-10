import { bankGradient, bankPreset, bankTextColor } from "@/lib/finance/banks";
import type { CardBrand, CreditCard } from "@/lib/finance/types";
import { cn } from "@/lib/utils";

function Chip() {
  return (
    <div className="relative w-[13cqw] shrink-0 aspect-[1.3] rounded-[18%] bg-[linear-gradient(135deg,#e9e9ea,#a9acb2_45%,#dcdde0_70%,#9a9da3)] shadow-inner">
      <div className="absolute inset-[22%_30%] rounded-[2px] border border-black/15" />
      <div className="absolute inset-x-0 top-1/2 h-px bg-black/15" />
    </div>
  );
}

function Contactless({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("fill-none stroke-current", className)} strokeWidth={2} strokeLinecap="round" aria-hidden>
      <path d="M8.5 7.5a6 6 0 0 1 0 9" />
      <path d="M12 5a9.5 9.5 0 0 1 0 14" />
      <path d="M15.5 2.5a13 13 0 0 1 0 19" />
    </svg>
  );
}

/** Marca da bandeira, desenhada de forma simples (sem logotipos oficiais). */
export function BrandMark({ brand, className }: { brand: CardBrand; className?: string }) {
  if (brand === "Mastercard")
    return (
      <span className={cn("relative inline-flex", className)} aria-label="Mastercard">
        <span className="size-[1em] rounded-full bg-[#eb001b]" />
        <span className="-ml-[0.38em] size-[1em] rounded-full bg-[#f79e1b] mix-blend-screen" />
      </span>
    );
  const label = brand === "American Express" ? "AMEX" : brand.toUpperCase();
  return <span className={cn("font-black tracking-tight italic", brand !== "Visa" && "text-[0.6em] not-italic tracking-wider", className)}>{label}</span>;
}

const Last4 = ({ last4 }: { last4?: string }) =>
  last4 ? <span className="font-mono text-[4.2cqw] tracking-[0.18em] opacity-90">•••• {last4}</span> : <span />;

/** Desenho do cartão: usa a cor do banco. */
export function CreditCardArt({ card, className }: { card: Pick<CreditCard, "bank" | "brand" | "name" | "tier" | "last4" | "color">; className?: string }) {
  const base = "relative aspect-[1.586] w-full overflow-hidden rounded-[6%/9.5%] shadow-[0_18px_40px_-18px_rgba(0,0,0,0.6)] select-none @container";

  // Cor do banco (ou a cor escolhida em "Personalizado").
  const bankName = card.bank === "outro" ? card.name : bankPreset(card.bank).name;
  return (
    <div className={cn(base, className)} style={{ background: bankGradient(card.bank, card.color), color: bankTextColor(card.bank) }}>
      <div className="absolute -top-[30%] -right-[15%] size-[75%] rounded-full bg-white/10" />
      <div className="absolute -bottom-[45%] -left-[10%] size-[80%] rounded-full bg-black/10" />
      <div className="absolute inset-0 flex flex-col justify-between p-[6%]">
        <div className="flex items-start justify-between gap-2">
          <span className="truncate text-[7.5cqw] leading-none font-bold tracking-tight">{bankName}</span>
          <Contactless className="size-[8cqw] shrink-0" />
        </div>
        <Chip />
        <div className="flex items-end justify-between">
          <Last4 last4={card.last4} />
          <div className="flex flex-col items-end leading-none">
            <BrandMark brand={card.brand} className="text-[9cqw]" />
            {card.tier && <span className="text-[3.6cqw] font-medium">{card.tier}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
