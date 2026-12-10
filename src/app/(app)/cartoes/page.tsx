import type { Metadata } from "next";

import { CardsPage } from "@/components/cards/cards-page";

export const metadata: Metadata = { title: "Cartões e contas" };

export default function Page() {
  return <CardsPage />;
}
