"use client";

import * as React from "react";
import { toast } from "sonner";

import {
  activeAccounts,
  budgetLines,
  calendarMonth,
  cardSummaries,
  categoryTotals,
  installmentsAhead,
  monthInsight,
  monthOverview,
  monthSpending,
  savingGoalOf,
  startOfDay,
  upcomingWeek,
  weekSummary,
  type Upcoming,
} from "@/lib/finance/calc";
import { useFinance } from "@/lib/finance/use-finance";
import { formatMonth } from "@/lib/format";
import { AvailablePanel } from "./available-panel";
import { BudgetsStrip } from "./budgets-strip";
import { InvestmentsStrip } from "./investments-strip";
import { InstallmentsPanel, RecentPanel, UpcomingPanel } from "./bottom-panels";
import { CardsCarousel } from "./cards-carousel";
import { CategoryDonut } from "./category-donut";
import { InsightBanner, WeekBanner } from "./insight-banner";
import { MonthCalendar } from "./month-calendar";
import { PanelSkeleton } from "./panel";
import { ReceiveIncomeDialog } from "./receive-income-dialog";
import { PayFixedBillDialog, type PayTarget } from "@/components/fixed-bills/pay-fixed-bill-dialog";

export function HomeDashboard() {
  const f = useFinance();
  const [receiving, setReceiving] = React.useState<Upcoming | null>(null);
  const [payingBill, setPayingBill] = React.useState<PayTarget | null>(null);

  if (!f) {
    return (
      <div className="grid gap-4 lg:grid-cols-12">
        <PanelSkeleton className="h-12 lg:col-span-12" />
        <PanelSkeleton className="h-[30rem] lg:col-span-5" />
        <PanelSkeleton className="h-[30rem] lg:col-span-7" />
      </div>
    );
  }

  const { data, actions, now, y, m } = f;

  const togglePaid = (item: Upcoming) => {
    if (item.kind === "income") {
      if (item.paid) actions.undoReceiveIncome(item.key);
      else setReceiving(item);
      return;
    }
    if (item.kind === "bill" && item.billId) {
      if (item.paid) return actions.undoFixedBill(item.key);
      const bill = data.fixedBills.find((b) => b.id === item.billId);
      if (bill) setPayingBill({ bill, due: item.date });
    } else if (item.kind === "card" && item.cardId) {
      const due = startOfDay(item.date).getTime();
      if (item.paid) {
        // Desfaz o último pagamento feito nesta sessão para esta fatura.
        const last = [...data.payments].reverse().find((p) => p.cardId === item.cardId && p.due === due && !p.id.startsWith("p-"));
        if (last) actions.undoCardPayment(last.id);
        return;
      }
      const id = actions.payCardBill({ cardId: item.cardId, due, amount: item.amount, accountId: item.accountId, date: now });
      toast.success(`${item.label} paga`, {
        description: `Saiu de ${item.accountName}.`,
        action: { label: "Desfazer", onClick: () => actions.undoCardPayment(id) },
      });
    }
  };

  const overview = monthOverview(data, now, y, m);
  const cats = categoryTotals(data, now, y, m);
  const insight = monthInsight(cats);

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-5">
        {insight && <InsightBanner {...insight} />}
        <WeekBanner w={weekSummary(data, now)} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5 [&>*]:min-w-0">
        <div className="lg:col-span-5">
          <AvailablePanel o={overview} accounts={activeAccounts(data)} monthLabel={formatMonth(new Date(y, m, 1))} goal={savingGoalOf(data)}
            onGoalChange={(v) => {
              actions.setBudget("saving", v);
              toast.success(v ? "Meta de economia atualizada" : "Meta de economia removida");
            }}
            incomes={data.incomes}
            onIncomeChange={(id, amount) => {
              actions.updateIncome(id, { amount });
              toast.success("Salário fixo atualizado", { description: "A renda da tela inicial já usa o valor novo." });
            }}
          />
        </div>
        <div className="lg:col-span-7">
          <CardsCarousel summaries={cardSummaries(data, now)} />
        </div>

        <div className="lg:col-span-6">
          <CategoryDonut cats={cats} />
        </div>
        <div className="lg:col-span-6">
          <MonthCalendar days={calendarMonth(data, now, y, m)} now={now} />
        </div>

        <BudgetsStrip lines={budgetLines(data, now, y, m)} />
        <InvestmentsStrip data={data} now={now} />

        <div className="lg:col-span-4">
          <UpcomingPanel items={upcomingWeek(data, now)} onTogglePaid={togglePaid} />
        </div>
        <div className="lg:col-span-4">
          <RecentPanel entries={monthSpending(data, y, m).filter((e) => e.amount > 0)} data={data} />
        </div>
        <div className="lg:col-span-4">
          <InstallmentsPanel months={installmentsAhead(data, now)} />
        </div>
      </div>
      <ReceiveIncomeDialog item={receiving} onClose={() => setReceiving(null)} />
      <PayFixedBillDialog target={payingBill} onClose={() => setPayingBill(null)} />
    </div>
  );
}
