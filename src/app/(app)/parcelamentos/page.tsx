import type { Metadata } from "next";

import { InstallmentsPage } from "@/components/installments/installments-page";

export const metadata: Metadata = { title: "Parcelamentos" };

export default function Page() {
  return <InstallmentsPage />;
}
