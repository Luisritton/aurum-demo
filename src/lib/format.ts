const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const brlCompact = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  notation: "compact",
  maximumFractionDigits: 1,
});

export const formatBRL = (value: number, compact = false) => (compact ? brlCompact : brl).format(value);

/** Converte o que o usuário digitou ("1.234,56", "1234,5", "R$ 80") em número. Devolve null se não for válido. */
export function parseBRL(input: string): number | null {
  let s = input.replace(/R\$|\s/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

/** Valor para preencher um campo de dinheiro ("1234,56"). */
export const toInputBRL = (n: number) => n.toFixed(2).replace(".", ",");

export const formatMonth = (d: Date) => {
  const s = d.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export function greeting(date: Date | null) {
  if (!date) return "Olá";
  const h = date.getHours();
  if (h < 5) return "Boa noite";
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}
