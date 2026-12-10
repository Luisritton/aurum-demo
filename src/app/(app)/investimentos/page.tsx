import type { Metadata } from "next";

import { InvestmentsPage } from "@/components/investments/investments-page";

export const metadata: Metadata = { title: "Investimentos" };

export default function Page() {
  return <InvestmentsPage />;
}
