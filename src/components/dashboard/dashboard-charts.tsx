"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import type {
  CardDebtEvolutionPoint,
  CategoryExpenseSlice,
  TimeSeriesPoint,
} from "@/domain/finance/aggregations";
import type { CreditCard } from "@/domain/finance/credit-card";
import type { CashFlowProjection } from "@/domain/finance/projection";
import { fmtDateShort, fmtMoney } from "@/lib/utils";

const CARD_SERIES_COLORS = [
  "hsl(var(--chart-2))",
  "hsl(var(--chart-3))",
  "hsl(var(--chart-4))",
  "hsl(var(--chart-5))",
  "hsl(var(--chart-1))",
];

function compactLempirasAxis(cents: number): string {
  const val = cents / 100;
  if (Math.abs(val) >= 1000) {
    return `L ${(val / 1000).toFixed(Math.abs(val) >= 10000 ? 0 : 1)}k`;
  }
  return `L ${Math.round(val)}`;
}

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
  granularity,
}: DashboardChartsProps) {
  const cashFlowConfig: ChartConfig = {
    income: { label: "Ingresos", color: "hsl(var(--chart-1))" },
    expense: { label: "Gastos", color: "hsl(var(--chart-2))" },
  };

  const cashFlowData = React.useMemo(
    () =>
      incomeVsExpense.map((p) => ({
        label: p.label,
        income: p.incomeHnlCents,
        expense: p.expenseHnlCents,
      })),
    [incomeVsExpense]
  );

  const debtConfig = React.useMemo<ChartConfig>(() => {
    const cfg: ChartConfig = {
      total: { label: "Total consolidado", color: "hsl(var(--foreground))" },
    };
    cards.forEach((c, idx) => {
      cfg[c.id] = {
        label: c.name,
        color: CARD_SERIES_COLORS[idx % CARD_SERIES_COLORS.length],
      };
    });
    return cfg;
  }, [cards]);

  const debtData = React.useMemo(
    () =>
      cardDebtEvolution.map((pt) => ({
        label: pt.label,
        total: pt.totalDebtHnlCents,
        ...pt.debtByCardHnlCents,
      })),
    [cardDebtEvolution]
  );

  const projectionConfig: ChartConfig = {
    net: { label: "Posición neta proyectada", color: "hsl(var(--chart-3))" },
  };

  const projectionData = React.useMemo(
    () =>
      projection.timeline.map((pt) => ({
        label: fmtDateShort(pt.date),
        net: pt.projectedNetPositionHnlCents,
        eventsCount: pt.items.length,
      })),
    [projection.timeline]
  );

  const categoryConfig = React.useMemo<ChartConfig>(() => {
    const cfg: ChartConfig = {};
    for (const slice of expensesByCategory) {
      cfg[slice.categoryId] = { label: slice.categoryName, color: slice.color };
    }
    return cfg;
  }, [expensesByCategory]);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* 1. Ingresos vs Gastos */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Ingresos vs Gastos</CardTitle>
          <CardDescription>
            Consolidado en HNL · agrupado por {granularity === "DAY" ? "día" : "mes"} (sin pagos de
            tarjeta ni transferencias)
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={cashFlowConfig} className="h-[260px]">
            <BarChart data={cashFlowData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={20} />
              <YAxis
                tickFormatter={compactLempirasAxis}
                tickLine={false}
                axisLine={false}
                width={60}
              />
              <ChartTooltip
                content={
                  <ChartTooltipContent valueFormatter={(val) => fmtMoney(val, "HNL")} />
                }
              />
              <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
              <Bar
                dataKey="income"
                name="Ingresos"
                fill="var(--color-income)"
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
              />
              <Bar
                dataKey="expense"
                name="Gastos"
                fill="var(--color-expense)"
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
              />
            </BarChart>
          </ChartContainer>
        </CardContent>
      </Card>

      {/* 2. Gastos por categoría */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Gastos por categoría</CardTitle>
          <CardDescription>Distribución porcentual de gastos reales del período</CardDescription>
        </CardHeader>
        <CardContent>
          {expensesByCategory.length === 0 ? (
            <div className="flex h-[260px] items-center justify-center text-sm text-muted-foreground">
              Sin gastos registrados en este período.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 items-center">
              <ChartContainer config={categoryConfig} className="h-[220px]">
                <PieChart>
                  <Pie
                    data={[...expensesByCategory]}
                    dataKey="totalHnlCents"
                    nameKey="categoryName"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={84}
                    paddingAngle={2}
                  >
                    {expensesByCategory.map((entry) => (
                      <Cell key={entry.categoryId} fill={entry.color} stroke="hsl(var(--card))" />
                    ))}
                  </Pie>
                  <ChartTooltip
                    content={
                      <ChartTooltipContent valueFormatter={(val) => fmtMoney(val, "HNL")} />
                    }
                  />
                </PieChart>
              </ChartContainer>

              <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
                {expensesByCategory.map((cat) => (
                  <div
                    key={cat.categoryId}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span className="truncate font-medium">{cat.categoryName}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      <span className="text-muted-foreground">{cat.percentage.toFixed(1)}%</span>
                      <span className="font-semibold">{fmtMoney(cat.totalHnlCents, "HNL")}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 3. Evolución de deuda de tarjetas */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Evolución de deuda de tarjetas</CardTitle>
          <CardDescription>
            Total consolidado (HNL + USD convertido) y detalle por tarjeta en el período
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={debtConfig} className="h-[260px]">
            <LineChart data={debtData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={20} />
              <YAxis
                tickFormatter={compactLempirasAxis}
                tickLine={false}
                axisLine={false}
                width={60}
              />
              <ChartTooltip
                content={
                  <ChartTooltipContent valueFormatter={(val) => fmtMoney(val, "HNL")} />
                }
              />
              <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
              <Line
                type="monotone"
                dataKey="total"
                name="Total consolidado"
                stroke="var(--color-total)"
                strokeWidth={2.5}
                dot={false}
              />
              {cards.slice(0, 4).map((card, idx) => (
                <Line
                  key={card.id}
                  type="monotone"
                  dataKey={card.id}
                  name={card.name}
                  stroke={CARD_SERIES_COLORS[idx % CARD_SERIES_COLORS.length]}
                  strokeWidth={1.6}
                  strokeDasharray="4 2"
                  dot={false}
                />
              ))}
            </LineChart>
          </ChartContainer>
        </CardContent>
      </Card>

      {/* 4. Línea de proyección de posición neta */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Proyección de posición neta</CardTitle>
          <CardDescription>
            Del {fmtDateShort(projection.referenceDate)} al {fmtDateShort(projection.targetDate)} ·
            Punto más bajo:{" "}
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
          <ChartContainer config={projectionConfig} className="h-[260px]">
            <AreaChart data={projectionData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="moniNetFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="hsl(var(--chart-3))" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="hsl(var(--chart-3))" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={18} />
              <YAxis
                tickFormatter={compactLempirasAxis}
                tickLine={false}
                axisLine={false}
                width={64}
              />
              <ReferenceLine y={0} stroke="hsl(var(--destructive))" strokeDasharray="4 4" />
              <ChartTooltip
                content={
                  <ChartTooltipContent valueFormatter={(val) => fmtMoney(val, "HNL")} />
                }
              />
              <Area
                type="stepAfter"
                dataKey="net"
                name="Posición neta proyectada"
                stroke="var(--color-net)"
                strokeWidth={2.5}
                fill="url(#moniNetFill)"
              />
            </AreaChart>
          </ChartContainer>
        </CardContent>
      </Card>
    </div>
  );
}
