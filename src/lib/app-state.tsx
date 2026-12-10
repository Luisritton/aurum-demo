"use client";

import * as React from "react";

type AppState = {
  /** Modo privacidade: esconde todos os valores em dinheiro. */
  privacy: boolean;
  togglePrivacy: () => void;
  /** Menu lateral recolhido (só no computador). */
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  /** Data/hora de quando a página abriu (null no servidor). */
  now: Date | null;
  /** Mês que o app está mostrando (dia 1 do mês; null no servidor). */
  month: Date | null;
  shiftMonth: (delta: number) => void;
  resetMonth: () => void;
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  quickAddOpen: boolean;
  setQuickAddOpen: (open: boolean) => void;
};

const AppStateContext = React.createContext<AppState | null>(null);

// "Agora" só existe no navegador: no servidor a página é pré-renderizada sem data.
let clientNow: Date | null = null;
const noopSubscribe = () => () => {};
const getClientNow = () => (clientNow ??= new Date());

export function useNow() {
  return React.useSyncExternalStore(noopSubscribe, getClientNow, () => null);
}

// Preferências lembradas neste navegador (privacidade, menu recolhido).
// Usa useSyncExternalStore: no servidor vale "false", no navegador lê o localStorage sem erro de hidratação.
const FLAG_EVENT = "aurum:flag";
const memoryFlags = new Map<string, boolean>();

function readFlag(key: string) {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return memoryFlags.get(key) ?? false;
  }
}

function writeFlag(key: string, value: boolean) {
  memoryFlags.set(key, value);
  try {
    localStorage.setItem(key, value ? "1" : "0");
  } catch {
    /* navegador sem armazenamento: vale só nesta aba */
  }
  window.dispatchEvent(new Event(FLAG_EVENT));
}

function subscribeFlags(onChange: () => void) {
  window.addEventListener(FLAG_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(FLAG_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export const PRIVACY_START_KEY = "aurum:privacy-start";
export { readFlag, writeFlag };
export const useFlag = (key: string) => useStoredFlag(key);

function useStoredFlag(key: string) {
  return React.useSyncExternalStore(subscribeFlags, () => readFlag(key), () => false);
}

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const privacy = useStoredFlag("aurum:privacy");
  const sidebarCollapsed = useStoredFlag("aurum:sidebar-collapsed");
  const now = useNow();
  const [monthOffset, setMonthOffset] = React.useState(0);
  const month = React.useMemo(
    () => (now ? new Date(now.getFullYear(), now.getMonth() + monthOffset, 1) : null),
    [now, monthOffset],
  );
  const [commandOpen, setCommandOpen] = React.useState(false);
  const [quickAddOpen, setQuickAddOpen] = React.useState(false);

  // "Abrir com os valores escondidos" (Ajustes): liga a privacidade toda vez que o app abre.
  React.useEffect(() => {
    if (readFlag(PRIVACY_START_KEY)) writeFlag("aurum:privacy", true);
  }, []);

  const value = React.useMemo<AppState>(
    () => ({
      privacy,
      togglePrivacy: () => writeFlag("aurum:privacy", !privacy),
      sidebarCollapsed,
      toggleSidebar: () => writeFlag("aurum:sidebar-collapsed", !sidebarCollapsed),
      now,
      month,
      shiftMonth: (delta) => setMonthOffset((o) => o + delta),
      resetMonth: () => setMonthOffset(0),
      commandOpen,
      setCommandOpen,
      quickAddOpen,
      setQuickAddOpen,
    }),
    [privacy, sidebarCollapsed, now, month, commandOpen, quickAddOpen],
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState() {
  const ctx = React.useContext(AppStateContext);
  if (!ctx) throw new Error("useAppState precisa estar dentro de AppStateProvider");
  return ctx;
}
