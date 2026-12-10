import type { MetadataRoute } from "next";

/** Permite "Adicionar à tela inicial" no celular: abre em tela cheia, como um app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Aurum · Controle financeiro",
    short_name: "Aurum",
    description: "Cartões, contas, faturas e metas num só lugar.",
    start_url: "/inicio",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    lang: "pt-BR",
    background_color: "#0c0a08",
    theme_color: "#141210",
    // Atalhos ao segurar o ícone do app (Android).
    shortcuts: [
      { name: "Calculadora de divisão", short_name: "Dividir conta", url: "/dividir?calculadora", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Parcelamentos", url: "/parcelamentos", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
