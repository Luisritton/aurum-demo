<p align="center"><img src="docs/brand/aurum-identidade.webp" alt="Aurum" width="640"></p>

<p align="center"><a href="README.md">English</a> · <strong>Português</strong></p>

# Aurum (demonstração)

Um painel de finanças pessoais pensado para o dia a dia no Brasil: fatura de cartão com fechamento e vencimento, compras parceladas, CDI e divisão de contas com amigos.

Criei o Aurum para mim e uso a versão completa todos os dias. **O app completo é privado e ainda não está aberto ao público.** Este repositório é uma demonstração separada, feita para qualquer pessoa testar.

> **Só demonstração.** Todos os nomes, contas, cartões e valores são fictícios. Não há cadastro nem banco de dados: as mudanças ficam só na memória e somem ao recarregar a página.

**Como testar:** abra a [demonstração online](https://aurum-demo-one.vercel.app/?lang=pt) e clique em **Testar o app**.

![Primeira página da demonstração, com o botão de teste](docs/screenshots/welcome.webp)

![Tela inicial](docs/screenshots/home.webp)

## O que ele faz

- **Início:** quanto está mesmo disponível no mês, previsão do fim do mês, cartões, gastos por categoria e calendário de vencimentos.
- **Lançamentos:** busca, filtros, edição em lote e sugestão automática de categoria.
- **Relatórios:** entradas e gastos, comparação com o mês anterior, evolução do saldo, rankings e exportação em CSV.
- **Cartões e contas:** faturas abertas, fechadas, pagas e vencidas, pagamento parcial e transferências.
- **Parcelamentos:** quanto cada mês já tem comprometido, antecipação de parcelas e o simulador "Posso parcelar?".
- **Contas fixas:** contas recorrentes, valores variáveis e lançamento automático no cartão.
- **Investimentos:** evolução do patrimônio, rendimento estimado pelo CDI e um plano educativo para o dinheiro. Não é recomendação de investimento.
- **Orçamentos e metas:** limites por categoria, teto do mês e metas de economia.
- **Dividir gastos:** pessoas, grupos, acertos e uma calculadora rápida para a conta do restaurante.
- **Em todo o app:** temas escuro e claro, modo que esconde os valores, busca com `Ctrl+K` e versão para celular.

## Telas

| Relatórios | Cartões e contas |
| --- | --- |
| ![Relatórios](docs/screenshots/reports.webp) | ![Cartões e contas](docs/screenshots/cards.webp) |
| **Parcelamentos** | **Investimentos** |
| ![Parcelamentos](docs/screenshots/installments.webp) | ![Investimentos](docs/screenshots/investments.webp) |
| **Orçamentos e metas** | **Dividir gastos** |
| ![Orçamentos e metas](docs/screenshots/budgets.webp) | ![Dividir gastos](docs/screenshots/split.webp) |

**Tema claro**

![Tela inicial no tema claro](docs/screenshots/home-light.webp)

**Celular**

![Início, calculadora de divisão e investimentos no celular](docs/screenshots/mobile.webp)

## Testes

```bash
npm test
```

Os testes cobrem datas de fatura, parcelas, pagamentos e divisão de contas, inclusive os centavos que sobram: R$ 100 em 3 parcelas dá 33,34 + 33,33 + 33,33.

## Como rodar no seu computador

É preciso ter o Node.js 20.9 ou mais novo. Não há chaves nem variáveis de ambiente para configurar.

```bash
npm install
npm run dev
```

Depois abra <http://localhost:3000>.

A única fonte externa de dados é a API pública do Banco Central, usada para a taxa CDI do dia. Se ela estiver fora do ar, o app usa uma taxa aproximada.

## Feito com

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, shadcn/ui com Base UI e gráficos em SVG escritos à mão.

## Onde fica cada coisa

| Caminho | Conteúdo |
| --- | --- |
| `src/app` | Páginas e a rota do CDI |
| `src/components/welcome` | Primeira página da demonstração |
| `src/components` | Telas e componentes da interface |
| `src/lib/finance` | Cálculos: faturas, parcelas, relatórios, divisões e investimentos |
| `src/lib/finance/sample.ts` | Os dados fictícios, gerados a partir da data de hoje |
| `tests` | Testes automatizados dos cálculos |

## Como eu fiz

O código foi escrito com ajuda de IA (Claude). Eu defini o que o app deveria fazer e as regras, revisei o resultado e testei. Continuo melhorando com base no meu uso diário.

## Licença

Nenhuma licença de código aberto foi concedida; todos os direitos reservados. Os nomes de bancos e bandeiras pertencem aos seus donos e aparecem só como exemplo. Este projeto não tem ligação com nenhum deles.
