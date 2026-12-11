<p align="center"><img src="docs/brand/aurum-identidade.webp" alt="Aurum" width="640"></p>

<p align="center"><strong>English</strong> · <a href="README.pt-BR.md">Português</a></p>

# Aurum (demo)

A personal finance dashboard built around how money works in Brazil: credit card statements with closing and due dates, interest-free installments, the CDI rate and splitting the bill with friends.

I built Aurum for myself and use the full version every day. **The full app is private and not open to the public yet.** This repository is a separate demo, made so that anyone can try it.

> **Demo only.** Every name, bank account, card and amount is fictional. There is no sign-up and no database: changes live in memory and disappear when you reload the page.

**How to try it:** open the [live demo](https://aurum-demo-one.vercel.app/?lang=en) and click **Try the demo**. The first page also has the menu translated into English.

The interface is in Brazilian Portuguese.

![First page of the demo, with the Try the demo button](docs/screenshots/welcome.webp)

![Home screen](docs/screenshots/home.webp)

## What it does

- **Home:** what is really available this month, end-of-month forecast, cards, spending by category and a calendar of due dates.
- **Transactions:** search, filters, bulk editing and an automatic category suggestion.
- **Reports:** income vs. spending, month over month, balance history, rankings and CSV export.
- **Cards and accounts:** open, closed, paid and overdue statements, partial payments and transfers.
- **Installments:** what each coming month already owes, early payment and a "can I afford it?" simulator.
- **Fixed bills:** recurring bills, variable amounts and automatic charges on a card.
- **Investments:** net worth over time, returns estimated from the CDI rate and an educational money plan. It is not investment advice.
- **Budgets and goals:** limits per category, a monthly cap and savings goals.
- **Splitting expenses:** people, groups, settlements and a quick calculator for restaurant bills.
- **Everywhere:** dark and light themes, privacy mode that hides amounts, `Ctrl+K` search and a mobile layout.

## Screenshots

| Reports | Cards and accounts |
| --- | --- |
| ![Reports](docs/screenshots/reports.webp) | ![Cards and accounts](docs/screenshots/cards.webp) |
| **Installments** | **Investments** |
| ![Installments](docs/screenshots/installments.webp) | ![Investments](docs/screenshots/investments.webp) |
| **Budgets and goals** | **Splitting expenses** |
| ![Budgets and goals](docs/screenshots/budgets.webp) | ![Splitting expenses](docs/screenshots/split.webp) |

**Light theme**

![Home screen in the light theme](docs/screenshots/home-light.webp)

**Mobile**

![Home, bill calculator and investments on a phone](docs/screenshots/mobile.webp)

## Tests

```bash
npm test
```

The tests cover statement dates, installments, payments and bill splitting, including the leftover cents: R$ 100 in 3 installments is 33.34 + 33.33 + 33.33.

## Run it locally

You need Node.js 20.9 or newer. There are no keys or environment variables to set.

```bash
npm install
npm run dev
```

Then open <http://localhost:3000>.

The only external data source is the public API of the Central Bank of Brazil, used for the current CDI rate. If it is unavailable, the app falls back to an approximate rate.

## Built with

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, shadcn/ui on Base UI, and hand-written SVG charts.

## Where things are

| Path | Contents |
| --- | --- |
| `src/app` | Pages and the CDI route |
| `src/components/welcome` | First page of the demo |
| `src/components` | Screens and interface components |
| `src/lib/finance` | Calculations: statements, installments, reports, splits and investments |
| `src/lib/finance/sample.ts` | The fictional data, generated from today's date |
| `tests` | Automated tests of the calculations |

## How I built it

The code was written with AI assistance (Claude). I defined what the app should do and its rules, reviewed the output and tested it. I keep improving it based on my own daily use.

## License

No open-source license has been granted; all rights reserved. Bank and card brand names belong to their owners and appear only as examples. This project is not affiliated with any of them.
