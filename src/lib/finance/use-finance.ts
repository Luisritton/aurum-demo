"use client";

import { useAppState } from "@/lib/app-state";
import { useFinanceStore } from "./store";

/** Dados financeiros de exemplo + ações para editá-los na memória. */
export function useFinance() {
  const { now, month } = useAppState();
  const { data, actions } = useFinanceStore();
  if (!now || !month || !data) return null;
  return { data, actions, now, y: month.getFullYear(), m: month.getMonth() };
}
