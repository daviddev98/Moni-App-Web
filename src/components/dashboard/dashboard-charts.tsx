"use client";

import * as React from "react";
import {
  BklitCategoryDonutChart,
  BklitIncomeExpenseBarChart,
  BklitSplineAreaChart,
} from "@/components/charts/bklit-charts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type {
  CardDebtEvolutionPoint,
  CategoryExpenseSlice,
  TimeSeriesPoint,
} from "@/domain/finance/aggregations";
import type { CreditCard } from "@/domain/finance/credit-card";
import type { CashFlowProjection } from "@/domain/finance/projection";
import { fmtDateShort, fmtMoney } from "@/lib/utils";

const BKLIT_CARD_COLORS = ["#6c72ff", "#facc15", "#38bdf8", "#a78bfa", "#34d399"];

interface DashboardChartsProps {
  readonly incomeVsExpense: readonly TimeSeriesPoint[];
  readonly expensesByCategory: readonly CategoryExpenseSlice[];
  readonly cardDebtEvolution: readonly CardDebtEvolutionPoint[];
  readonly cards: readonly CreditCard[];
  readonly projection: CashFlowProjection;
  readonly granularity: "DAY" | "MONTH";
}

export function DashboardCharts({
  incomeVsExpense,
  expensesByCategory,
  cardDebtEvolution,
  cards,
  projection,
}: DashboardChartsProps) {
  const cashFlowData = React.useMemo(
    () =>
      incomeVsExpense.map((p) => ({
        label: p.label,
        income: p.incomeHnlCents,
        expense: p.expenseHnlCents,
      })),
    [incomeVsExpense]
  );

  const debtData = React.useMemo(
    () =>
      cardDebtEvolution.map((pt) => ({
        label: pt.label,
        total: pt.totalDebtHnlCents,
        ...pt.debtByCardHnlCents,
      })),
    [cardDebtEvolution]
  );

  const debtSeries = React.useMemo(() => {
    const base: { key: string; label: string; color: string; dashed?: boolean }[] = [
      { key: "total", label: "Total consolidado", color: "#6c72ff" },
    ];
    cards.slice(0, 4).forEach((card, idx) => {
      base.push({
        key: card.id,
        label: card.name,
        color: BKLIT_CARD_COLORS[(idx + 1) % BKLIT_CARD_COLORS.length] ?? "#facc15",
        dashed: true,
      });
    });
    return base;
  }, [cards]);

  const projectionData = React.useMemo(
    () =>
      projection.timeline.map((pt) => ({
        label: fmtDateShort(pt.date),
        net: pt.projectedNetPositionHnlCents,
      })),
    [projection.timeline]
  );

  const projectionSeries = React.useMemo(
    () => [{ key: "net", label: "Posición neta proyectada", color: "#6c72ff" }],
    []
  );

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* 1. Ingresos vs Gastos (Bklit Fig. 04 Bar Chart) */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Ingresos vs Gastos</CardTitle>
        </CardHeader>
        <CardContent>
          <BklitIncomeExpenseBarChart data={cashFlowData} />
        </CardContent>
      </Card>

      {/* 2. Gastos por categoría (Bklit Fig. 02 Donut + Hatched Patterns) */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Gastos por categoría</CardTitle>
        </CardHeader>
        <CardContent>
          {expensesByCategory.length === 0 ? (
            <div className="flex h-[230px] items-center justify-center text-sm text-muted-foreground">
              Sin gastos registrados en este período.
            </div>
          ) : (
            <BklitCategoryDonutChart slices={expensesByCategory} />
          )}
        </CardContent>
      </Card>

      {/* 3. Evolución de deuda de tarjetas (Bklit Fig. 01 Spline Area Chart) */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Evolución de deuda de tarjetas</CardTitle>
        </CardHeader>
        <CardContent>
          <BklitSplineAreaChart data={debtData} series={debtSeries} />
        </CardContent>
      </Card>

      {/* 4. Proyección de posición neta (Bklit Fig. 01 Spline Area Chart) */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Proyección de posición neta</CardTitle>
          <CardDescription>
            Del {fmtDateShort(projection.referenceDate)} al {fmtDateShort(projection.targetDate)} ·
            Mínimo:{" "}
            <span
              className={
                projection.lowestPoint.isNegative
                  ? "font-semibold text-destructive"
                  : "font-semibold text-foreground"
              }
            >
              {fmtMoney(projection.lowestPoint.projectedNetPositionHnlCents, "HNL")}
            </span>{" "}
            ({fmtDateShort(projection.lowestPoint.date)})
          </CardDescription>
        </CardHeader>
        <CardContent>
          <BklitSplineAreaChart data={projectionData} series={projectionSeries} showZeroLine />
        </CardContent>
      </Card>
    </div>
  );
}
