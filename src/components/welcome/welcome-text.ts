// Textos da entrada da demonstração. O app em si está só em português.
export type WelcomeLanguage = "en" | "pt";

const en = {
  badge: "Public demo",
  title: "A personal finance dashboard built for Brazil",
  intro:
    "Credit card statements, interest-free installments, fixed bills, investments and shared expenses in one place. I built Aurum for myself and use the full version every day.",
  noteTitle: "Before you try it",
  notes: [
    "The full app is private and not open to the public yet.",
    "This demo has no sign-up. Every name, card and amount is fictional.",
    "Add, edit and delete as you like. Changes disappear when you reload the page.",
  ],
  cta: "Try the demo",
  code: "View the code",
  menuTitle: "The app is in Brazilian Portuguese. Here is the menu in English:",
  menu: [
    ["Início", "Home"],
    ["Lançamentos", "Transactions"],
    ["Relatórios", "Reports"],
    ["Cartões e contas", "Cards and accounts"],
    ["Parcelamentos", "Installments"],
    ["Contas fixas", "Fixed bills"],
    ["Investimentos", "Investments"],
    ["Orçamentos e metas", "Budgets and goals"],
    ["Dividir gastos", "Split expenses"],
  ],
  preview: "Aurum home screen with fictional data",
  author: "Built by Luis Ritton with AI assistance.",
};

const pt: typeof en = {
  badge: "Demonstração pública",
  title: "Um painel de finanças pessoais feito para o Brasil",
  intro:
    "Faturas de cartão, compras parceladas, contas fixas, investimentos e divisão de gastos num só lugar. Criei o Aurum para mim e uso a versão completa todos os dias.",
  noteTitle: "Antes de testar",
  notes: [
    "O app completo é privado e ainda não está aberto ao público.",
    "Esta demonstração não pede cadastro. Todos os nomes, cartões e valores são fictícios.",
    "Pode adicionar, editar e apagar à vontade. As mudanças somem ao recarregar a página.",
  ],
  cta: "Testar o app",
  code: "Ver o código",
  menuTitle: "",
  menu: [],
  preview: "Tela inicial do Aurum com dados fictícios",
  author: "Feito por Luis Ritton com ajuda de IA.",
};

export const WELCOME_TEXT: Record<WelcomeLanguage, typeof en> = { en, pt };
