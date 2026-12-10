import type { Metadata } from "next";

import { SplitsPage } from "@/components/splits/splits-page";

export const metadata: Metadata = { title: "Dividir gastos" };

export default function Page() {
  return <SplitsPage />;
}
