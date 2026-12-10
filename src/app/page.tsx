import type { Metadata } from "next";

import { WelcomePage } from "@/components/welcome/welcome-page";

export const metadata: Metadata = {
  title: { absolute: "Aurum · Demo" },
  description: "Personal finance dashboard for Brazil. Public demo with fictional data, no sign-up.",
};

/** Entrada da demonstração: explica o projeto e leva ao app com um botão. */
export default function Welcome() {
  return <WelcomePage />;
}
