import {
  Baby,
  BookOpen,
  Car,
  Coffee,
  Dog,
  Dumbbell,
  Gamepad2,
  Gift,
  GraduationCap,
  HeartPulse,
  History,
  Home,
  Laptop,
  Music,
  Plane,
  ReceiptText,
  Scissors,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Tv,
  Utensils,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";

/** Ids das categorias que vêm com o app. Categorias criadas pelo usuário têm ids "c-…". */
export type BuiltinCategoryId = "contas" | "alimentacao" | "compras" | "transporte" | "lazer" | "saude" | "assinaturas" | "outros";
export type CategoryId =
  | BuiltinCategoryId
  /** Saldo anterior ao app (gastos de antes de usar o app). Não entra nos gráficos nem no gasto do mês. */
  | "anterior"
  | (string & {});

export type Category = { id: CategoryId; label: string; icon: LucideIcon; iconName: string; color: string; hidden?: boolean; custom?: boolean };

/** Ícones disponíveis para escolher. */
export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  ReceiptText,
  Utensils,
  ShoppingBag,
  Car,
  Gamepad2,
  HeartPulse,
  Tv,
  Wallet,
  ShoppingCart,
  Coffee,
  Home,
  Plane,
  GraduationCap,
  BookOpen,
  Dumbbell,
  Shirt,
  Scissors,
  Sparkles,
  Gift,
  Dog,
  Baby,
  Laptop,
  Music,
  Wrench,
};

/**
 * Cores FIXAS por posição (--cat-1 … --cat-12), validadas para daltonismo.
 * As 8 primeiras são das categorias do app; 9 a 12 vão para as criadas pelo usuário, na ordem de criação.
 * Nunca gere cores novas: a partir da 13ª, use "Outros".
 */
export const MAX_CATEGORIES = 12;
const slotColor = (slot: number) => `var(--cat-${slot})`;

const BUILTIN: { id: BuiltinCategoryId; label: string; icon: string; slot: number }[] = [
  { id: "contas", label: "Contas fixas", icon: "ReceiptText", slot: 1 },
  { id: "alimentacao", label: "Alimentação", icon: "Utensils", slot: 2 },
  { id: "compras", label: "Compras", icon: "ShoppingBag", slot: 3 },
  { id: "transporte", label: "Transporte", icon: "Car", slot: 4 },
  { id: "lazer", label: "Lazer", icon: "Gamepad2", slot: 5 },
  { id: "saude", label: "Saúde", icon: "HeartPulse", slot: 6 },
  { id: "assinaturas", label: "Assinaturas", icon: "Tv", slot: 7 },
  { id: "outros", label: "Outros", icon: "Wallet", slot: 8 },
];

/** Não podem ser apagadas (têm papel especial nos cálculos), só renomeadas. */
export const PROTECTED_CATEGORIES: CategoryId[] = ["contas", "assinaturas", "outros"];

/** Ajustes do usuário: renomear, trocar ícone, esconder; e as categorias criadas. */
export type CategorySetting = { id: string; label?: string; icon?: string; hidden?: boolean; custom?: boolean; slot?: number };

const build = (settings: CategorySetting[]): Category[] => {
  const byId = new Map(settings.map((s) => [s.id, s]));
  const base = BUILTIN.map((b) => {
    const s = byId.get(b.id);
    const iconName = s?.icon && CATEGORY_ICONS[s.icon] ? s.icon : b.icon;
    return { id: b.id, label: s?.label?.trim() || b.label, iconName, icon: CATEGORY_ICONS[iconName], color: slotColor(b.slot), hidden: !!s?.hidden };
  });
  const custom = settings
    .filter((s) => s.custom && s.slot && s.slot > 8 && s.slot <= MAX_CATEGORIES)
    .sort((a, b) => a.slot! - b.slot!)
    .map((s) => {
      const iconName = s.icon && CATEGORY_ICONS[s.icon] ? s.icon : "Sparkles";
      return { id: s.id, label: s.label?.trim() || "Nova categoria", iconName, icon: CATEGORY_ICONS[iconName], color: slotColor(s.slot!), hidden: !!s.hidden, custom: true };
    });
  // "Outros" sempre por último.
  const outros = base.find((c) => c.id === "outros")!;
  return [...base.filter((c) => c.id !== "outros"), ...custom, outros];
};

/**
 * Todas as categorias (inclusive as escondidas), na ordem e com as cores fixas.
 * É uma lista viva: o app chama applyCategorySettings quando carrega os ajustes do usuário.
 */
export const CATEGORIES: Category[] = build([]);

export function applyCategorySettings(settings: CategorySetting[]) {
  const next = build(settings);
  CATEGORIES.splice(0, CATEGORIES.length, ...next);
}

/** Categorias para escolher num formulário (sem as escondidas, a não ser a que já está escolhida). */
export const pickerCategories = (current?: CategoryId) => CATEGORIES.filter((c) => !c.hidden || c.id === current);

/** Próxima cor livre (9 a 12) para uma categoria nova, ou null se já chegou ao limite. */
export const nextCustomSlot = (settings: CategorySetting[]) => {
  const used = new Set(settings.filter((s) => s.custom).map((s) => s.slot));
  for (let slot = 9; slot <= MAX_CATEGORIES; slot++) if (!used.has(slot)) return slot;
  return null;
};

/** Categoria especial do saldo anterior ao app: fica fora de CATEGORIES (não tem cor de gráfico). */
export const OPENING_CATEGORY: Category = { id: "anterior", label: "Saldo anterior ao app", icon: History, iconName: "History", color: "var(--muted-foreground)" };

/** Categoria removida (lançamento antigo que ficou sem categoria): aparece como "Outros". */
export const categoryById = (id: CategoryId) =>
  CATEGORIES.find((c) => c.id === id) ?? (id === "anterior" ? OPENING_CATEGORY : CATEGORIES.find((c) => c.id === "outros")!);
