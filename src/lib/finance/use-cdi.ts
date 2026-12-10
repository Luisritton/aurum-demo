"use client";

import * as React from "react";

import { FALLBACK_CDI } from "./investing";

/** Taxa CDI (% a.a.) do Banco Central, lembrada no aparelho por 12 horas. Sem resposta, usa um valor aproximado. */
export type Cdi = { rate: number; date: string | null; approx: boolean };

const KEY = "aurum:cdi";
const TTL = 12 * 60 * 60 * 1000;
const FALLBACK: Cdi = { rate: FALLBACK_CDI, date: null, approx: true };

function cached(): Cdi | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Cdi & { at: number };
    return Date.now() - v.at < TTL ? { rate: v.rate, date: v.date, approx: false } : null;
  } catch {
    return null;
  }
}

let memory: Cdi | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function load() {
  if (memory || loading) return;
  const c = cached();
  if (c) {
    memory = c;
    return;
  }
  loading = fetch("/api/cdi")
    .then((r) => (r.ok ? r.json() : null))
    .then((v: { rate: number; date: string } | null) => {
      memory = v ? { rate: v.rate, date: v.date, approx: false } : FALLBACK;
      if (v)
        try {
          localStorage.setItem(KEY, JSON.stringify({ ...memory, at: Date.now() }));
        } catch {
          /* sem armazenamento */
        }
    })
    .catch(() => {
      memory = FALLBACK;
    })
    .finally(() => listeners.forEach((l) => l()));
}

export function useCdi(): Cdi {
  return React.useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      load();
      return () => listeners.delete(cb);
    },
    () => memory ?? FALLBACK,
    () => FALLBACK,
  );
}
