import type { Metadata } from "next";

import { FixedBillsPage } from "@/components/fixed-bills/fixed-bills-page";

export const metadata: Metadata = { title: "Contas fixas" };

export default function Page() {
  return <FixedBillsPage />;
}
