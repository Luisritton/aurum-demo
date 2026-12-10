import { cacheLife } from "next/cache";

/**
 * Taxa CDI anual (% a.a.) do Banco Central (série 4389, pública e gratuita).
 * Guardada em cache por algumas horas: a taxa muda no máximo uma vez por dia útil.
 */
async function latestCdi(): Promise<{ rate: number; date: string } | null> {
  "use cache";
  cacheLife("hours");
  try {
    const res = await fetch("https://api.bcb.gov.br/dados/serie/bcdata.sgs.4389/dados/ultimos/1?formato=json", { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const [last] = (await res.json()) as { data: string; valor: string }[];
    const rate = Number(last?.valor);
    return Number.isFinite(rate) && rate > 0 ? { rate, date: last.data } : null;
  } catch {
    return null;
  }
}

export async function GET() {
  const cdi = await latestCdi();
  if (!cdi) return Response.json({ error: "Banco Central fora do ar" }, { status: 503 });
  return Response.json(cdi);
}
