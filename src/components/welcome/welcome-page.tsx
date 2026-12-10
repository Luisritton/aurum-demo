"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check, Code } from "lucide-react";

import { Logo } from "@/components/shell/logo";
import { cn } from "@/lib/utils";
import { WELCOME_TEXT, type WelcomeLanguage } from "./welcome-text";

const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "pt", label: "Português" },
] as const;

const isLanguage = (v: string | null): v is WelcomeLanguage => v === "en" || v === "pt";

/** Idioma inicial: `?lang=` no link ou o do navegador. No servidor, inglês. */
function detectLanguage(): WelcomeLanguage {
  const fromLink = new URLSearchParams(window.location.search).get("lang");
  if (isLanguage(fromLink)) return fromLink;
  return window.navigator.language.toLowerCase().startsWith("pt") ? "pt" : "en";
}
const noSubscription = () => () => {};

export function WelcomePage() {
  const detected = React.useSyncExternalStore(noSubscription, detectLanguage, () => "en" as const);
  const [chosen, setChosen] = React.useState<WelcomeLanguage | null>(null);
  const language = chosen ?? detected;
  const t = WELCOME_TEXT[language];

  return (
    <div
      lang={language === "pt" ? "pt-BR" : "en"}
      className="dark min-h-dvh bg-[radial-gradient(120%_90%_at_10%_0%,oklch(0.82_0.12_86/0.18),transparent_55%),linear-gradient(160deg,oklch(0.2_0.01_75),oklch(0.13_0.006_75))] text-foreground"
    >
      <div className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col px-5 py-6 sm:px-8">
        <header className="flex items-center justify-between gap-4">
          <Logo />
          <div className="flex rounded-full border border-white/15 p-0.5 text-xs font-medium">
            {LANGUAGES.map(({ code, label }) => (
              <button
                key={code}
                type="button"
                aria-pressed={language === code}
                onClick={() => setChosen(code)}
                className={cn("rounded-full px-3 py-1", language === code ? "bg-gold-gradient text-[oklch(0.22_0.03_70)]" : "text-white/70 hover:text-white")}
              >
                {label}
              </button>
            ))}
          </div>
        </header>

        <main className="grid flex-1 items-center gap-10 py-10 lg:grid-cols-[1fr_1.1fr] lg:gap-14">
          <div>
            <span className="rounded-full border border-gold-500/40 px-3 py-1 text-xs font-medium text-gold-300">{t.badge}</span>
            <h1 className="cn-font-heading mt-5 text-3xl leading-tight font-semibold text-balance sm:text-4xl">{t.title}</h1>
            <p className="mt-4 text-white/70">{t.intro}</p>

            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href="/inicio"
                className="inline-flex items-center gap-2 rounded-xl bg-gold-gradient px-6 py-3 font-semibold text-[oklch(0.22_0.03_70)] transition-opacity hover:opacity-90"
              >
                {t.cta} <ArrowRight className="size-4" />
              </Link>
              <a
                href="https://github.com/Luisritton/aurum-demo"
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-5 py-3 font-medium text-white/85 hover:bg-white/5"
              >
                <Code className="size-4" /> {t.code}
              </a>
            </div>

            <h2 className="mt-9 text-sm font-semibold">{t.noteTitle}</h2>
            <ul className="mt-2 space-y-2 text-sm text-white/70">
              {t.notes.map((note) => (
                <li key={note} className="flex gap-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-gold-400" /> {note}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <Link href="/inicio" className="block overflow-hidden rounded-2xl border border-white/10 shadow-2xl shadow-black/50">
              <Image src="/preview/home.webp" alt={t.preview} width={PREVIEW.width} height={PREVIEW.height} priority className="h-auto w-full" />
            </Link>
            {t.menu.length > 0 && (
              <div className="mt-6 text-xs text-white/60">
                <p>{t.menuTitle}</p>
                <dl className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
                  {t.menu.map(([portuguese, english]) => (
                    <div key={portuguese} className="flex justify-between gap-3 border-b border-white/10 py-1">
                      <dt lang="pt-BR">{portuguese}</dt>
                      <dd className="text-white/85">{english}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </div>
        </main>

        <footer className="border-t border-white/10 pt-4 text-xs text-white/50">{t.author}</footer>
      </div>
    </div>
  );
}

/** Tamanho real do arquivo em public/preview/home.webp. */
const PREVIEW = { width: 1440, height: 900 };
