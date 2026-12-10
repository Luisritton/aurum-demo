import type { BankId } from "./types";

export type BankPreset = {
  id: BankId;
  name: string;
  /** Cor de identificação (pontinhos, ícones). */
  color: string;
  /** Fundo de cartões e minicartões. */
  gradient: string;
};

/** Modelos prontos dos bancos. "Personalizado" usa a cor escolhida pelo usuário. */
export const BANKS: BankPreset[] = [
  { id: "bb", name: "Banco do Brasil", color: "#fcd116", gradient: "linear-gradient(135deg,#ffe25a,#fcd116 55%,#d9ae00)" },
  { id: "bradesco", name: "Bradesco", color: "#cc092f", gradient: "linear-gradient(120deg,#e5002b 0%,#b0144f 55%,#6a2a8c 100%)" },
  { id: "c6", name: "C6 Bank", color: "#242424", gradient: "linear-gradient(150deg,#3a3a3a,#1a1a1a)" },
  { id: "caixa", name: "Caixa", color: "#0066b3", gradient: "linear-gradient(135deg,#1a86d6,#0066b3 55%,#004c86)" },
  { id: "inter", name: "Inter", color: "#ff7a00", gradient: "linear-gradient(135deg,#ff9a3c,#ff7a00 60%,#e06200)" },
  { id: "itau", name: "Itaú", color: "#ec7000", gradient: "linear-gradient(135deg,#ff8a1f,#ec7000 55%,#c95d00)" },
  { id: "mercadopago", name: "Mercado Pago", color: "#2d3142", gradient: "linear-gradient(150deg,#3a3f50,#262a37)" },
  { id: "nubank", name: "Nubank", color: "#820ad1", gradient: "linear-gradient(135deg,#9b30e8,#820ad1 55%,#5c0794)" },
  { id: "santander", name: "Santander", color: "#ec0000", gradient: "linear-gradient(135deg,#ff2a2a,#ec0000 55%,#b30000)" },
  { id: "outro", name: "Personalizado", color: "#8a7350", gradient: "" },
];

export const bankPreset = (id: BankId) => BANKS.find((b) => b.id === id) ?? BANKS[BANKS.length - 1];

/** Bancos com fundo claro precisam de texto escuro. */
export const bankTextColor = (id: BankId) => (id === "bb" ? "#1b2a5c" : "#ffffff");

export function bankColor(id: BankId, custom?: string) {
  return id === "outro" ? custom ?? bankPreset(id).color : bankPreset(id).color;
}

export function bankGradient(id: BankId, custom?: string) {
  if (id !== "outro") return bankPreset(id).gradient;
  const c = custom ?? bankPreset(id).color;
  return `linear-gradient(135deg, color-mix(in oklch, ${c} 80%, white), ${c} 55%, color-mix(in oklch, ${c} 70%, black))`;
}

/** Compatibilidade com o código da tela inicial. */
export const BANK_COLOR = Object.fromEntries(BANKS.map((b) => [b.id, b.color])) as Record<BankId, string>;
