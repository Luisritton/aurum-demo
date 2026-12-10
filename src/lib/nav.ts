import {
  ArrowLeftRight,
  CalendarClock,
  ChartPie,
  CreditCard,
  LayoutDashboard,
  Repeat,
  Settings,
  Target,
  TrendingUp,
  Users,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  shortLabel?: string;
  icon: LucideIcon;
  description: string;
  /** O que a tela vai ter quando for construída (aparece na tela vazia). */
  planned: string[];
};

export type NavGroup = { label: string; items: NavItem[] };

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Visão geral",
    items: [
      {
        href: "/",
        label: "Início",
        icon: LayoutDashboard,
        description: "Seu resumo financeiro do mês.",
        planned: [
          "Carrossel dos cartões com limite, uso, fechamento e vencimento",
          "Disponível no mês somando contas e cartões",
          "Gastos por categoria em gráfico",
          "Calendário com vencimentos e resumo do dia",
          "Previsão de quanto sobra no fim do mês",
        ],
      },
      {
        href: "/lancamentos",
        label: "Lançamentos",
        icon: ArrowLeftRight,
        description: "Todos os gastos e entradas.",
        planned: ["Lista com busca e filtros", "Importar extrato", "Editar e categorizar em lote"],
      },
      {
        href: "/relatorios",
        label: "Relatórios",
        icon: ChartPie,
        description: "Para onde o seu dinheiro está indo.",
        planned: ["Comparativo entre meses", "Evolução do saldo", "Ranking de categorias e lojas"],
      },
    ],
  },
  {
    label: "Dinheiro",
    items: [
      {
        href: "/cartoes",
        label: "Cartões e contas",
        shortLabel: "Cartões",
        icon: CreditCard,
        description: "Cartões de crédito, contas e faturas.",
        planned: ["Cadastro de cartões e contas", "Faturas mês a mês", "Limite e melhor dia de compra"],
      },
      {
        href: "/parcelamentos",
        label: "Parcelamentos",
        icon: CalendarClock,
        description: "Compras parceladas e quanto já está comprometido.",
        planned: ["Parcelas restantes de cada compra", "Comprometido nos próximos meses", "Quando cada parcela termina"],
      },
      {
        href: "/contas-fixas",
        label: "Contas fixas",
        icon: Repeat,
        description: "Aluguel, assinaturas e contas mensais.",
        planned: ["Contas recorrentes", "Aviso antes de vencer", "Marcar como paga"],
      },
      {
        href: "/investimentos",
        label: "Investimentos",
        icon: TrendingUp,
        description: "Quanto você tem investido e como evoluiu.",
        planned: ["Saldo por aplicação", "Aportes e resgates", "Evolução no tempo"],
      },
    ],
  },
  {
    label: "Planejamento",
    items: [
      {
        href: "/orcamentos",
        label: "Orçamentos e metas",
        shortLabel: "Metas",
        icon: Target,
        description: "Limites por categoria e metas de economia.",
        planned: ["Limite mensal por categoria", "Metas com prazo e progresso", "Alertas ao chegar em 80%"],
      },
      {
        href: "/dividir",
        label: "Dividir gastos",
        icon: Users,
        description: "Quem te deve, quem você deve, grupos e calculadora de divisão.",
        planned: ["Grupos e participantes", "Quem deve quanto", "Acertar contas"],
      },
    ],
  },
];

export const SETTINGS_ITEM: NavItem = {
  href: "/configuracoes",
  label: "Categorias e ajustes",
  shortLabel: "Ajustes",
  icon: Settings,
  description: "Categorias, tema e preferências.",
  planned: ["Categorias com ícone e cor", "Perfil e conta", "Tema, moeda e preferências"],
};

export const ALL_NAV_ITEMS: NavItem[] = [...NAV_GROUPS.flatMap((g) => g.items), SETTINGS_ITEM];

export function findNavItem(pathname: string) {
  return ALL_NAV_ITEMS.find((i) => (i.href === "/" ? pathname === "/" : pathname.startsWith(i.href)));
}
