"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, BarChart3 } from "lucide-react";
import type { DashboardData } from "@/application/use-cases/dashboard-use-cases";
import { DashboardCharts } from "@/components/dashboard/dashboard-charts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { CreditCard } from "@/domain/finance/credit-card";
import { cn, fmtMoney } from "@/lib/utils";

interface DashboardChartsViewProps {
  readonly data: DashboardData;
  readonly cards: readonly CreditCard[];
  readonly backHref: string;
}

export function DashboardChartsView({ data, cards, backHref }: DashboardChartsViewProps) {
  const { aggregations, projection } = data;

  return (
    <div className="dashboard-theme space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Button asChild variant="outline" size="icon" className="h-9 w-9 shrink-0 rounded-xl">
            <Link href={backHref} aria-label="Volver al Dashboard">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <BarChart3 className="h-6 w-6 text-primary shrink-0" />
              <span className="truncate">Gráficos</span>
            </h1>
          </div>
        </div>

        <Badge variant="secondary" className="text-xs px-3 py-1">
          {data.period.label}
        </Badge>
      </div>

      {/* Compact Period Totals Strip */}
      <div className="grid grid-cols-3 gap-2.5 rounded-2xl border border-border bg-card p-3.5 text-center">
        <div>
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Ingresos</p>
          <p className="text-sm sm:text-base font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
            {fmtMoney(aggregations.totals.totalIncomeHnlCents, "HNL")}
          </p>
        </div>
        <div className="border-x border-border/70 px-1">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Gastos</p>
          <p className="text-sm sm:text-base font-bold tabular-nums text-destructive mt-0.5">
            {fmtMoney(aggregations.totals.totalExpenseHnlCents, "HNL")}
          </p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Flujo neto</p>
          <p
            className={cn(
              "text-sm sm:text-base font-bold tabular-nums mt-0.5",
              aggregations.totals.netCashFlowHnlCents < 0
                ? "text-destructive"
                : "text-emerald-600 dark:text-emerald-400"
            )}
          >
            {fmtMoney(aggregations.totals.netCashFlowHnlCents, "HNL", { showSign: true })}
          </p>
        </div>
      </div>

      {/* 4 Bklit UI Charts */}
      <DashboardCharts
        incomeVsExpense={aggregations.incomeVsExpenseSeries}
        expensesByCategory={aggregations.expensesByCategory}
        cardDebtEvolution={aggregations.cardDebtEvolution}
        cards={cards}
        projection={projection}
        granularity={data.period.granularity}
      />
    </div>
  );
}
