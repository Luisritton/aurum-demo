import type { Metadata } from "next";

import { CardDetail } from "@/components/cards/card-detail";

export const metadata: Metadata = { title: "Cartão" };

// Página que depende do cartão escolhido na URL: é montada na hora, sem pré-renderização.
export const instant = false;

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CardDetail id={id} />;
}
