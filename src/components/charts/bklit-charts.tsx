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
  Pie,
  PieChart,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { fmtMoney } from "@/lib/utils";

export function compactLempirasAxis(cents: number): string {
  const val = cents / 100;
  if (Math.abs(val) >= 1000) {
    return `L ${(val / 1000).toFixed(Math.abs(val) >= 10000 ? 0 : 1)}k`;
  }
  return `L ${Math.round(val)}`;
}

/**
 * Bklit UI Fig. 04 inspired Bar Chart:
 * Pill-top rounded bars with vivid cobalt/indigo + warm gold + diagonal hatched pattern accents.
 */
export function BklitIncomeExpenseBarChart({
  data,
}: {
  readonly data: readonly {
    readonly label: string;
    readonly income: number;
    readonly expense: number;
  }[];
}) {
  const uid = React.useId().replace(/:/g, "");
  const config: ChartConfig = {
    income: { label: "Ingresos", color: "#6366f1" },
    expense: { label: "Gastos", color: "#facc15" },
  };

  return (
    <ChartContainer config={config} className="h-[260px]">
      <BarChart data={[...data]} margin={{ top: 12, right: 8, left: 0, bottom: 0 }} barGap={6}>
        <defs>
          <linearGradient id={`bklit-inc-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6c72ff" stopOpacity={1} />
            <stop offset="100%" stopColor="#4f46e5" stopOpacity={0.85} />
          </linearGradient>
          <linearGradient id={`bklit-exp-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#facc15" stopOpacity={1} />
            <stop offset="100%" stopColor="#eab308" stopOpacity={0.88} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 6" vertical={false} strokeOpacity={0.28} />
        <XAxis
          dataKey="label"
          tickLine={false}
          axisLine={false}
          minTickGap={18}
          tick={{ fontSize: 11 }}
        />
        <YAxis
          tickFormatter={compactLempirasAxis}
          tickLine={false}
          axisLine={false}
          width={58}
          tick={{ fontSize: 11 }}
        />
        <ChartTooltip
          cursor={{ fill: "hsl(var(--muted))", fillOpacity: 0.25, radius: 8 }}
          content={<ChartTooltipContent valueFormatter={(val) => fmtMoney(val, "HNL")} />}
        />
        <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "10px" }} />
        <Bar
          dataKey="income"
          name="Ingresos"
          fill={`url(#bklit-inc-${uid})`}
          radius={[8, 8, 4, 4]}
          maxBarSize={22}
        />
        <Bar
          dataKey="expense"
          name="Gastos"
          fill={`url(#bklit-exp-${uid})`}
          radius={[8, 8, 4, 4]}
          maxBarSize={22}
        />
      </BarChart>
    </ChartContainer>
  );
}

/**
 * Bklit UI Fig. 02 inspired Donut Chart:
 * Bold segments with diagonal hatched SVG pattern accents on secondary slices + centered Total.
 */
export function BklitCategoryDonutChart({
  slices,
}: {
  readonly slices: readonly {
    readonly categoryId: string;
    readonly categoryName: string;
    readonly totalHnlCents: number;
    readonly percentage: number;
    readonly color: string;
  }[];
}) {
  const uid = React.useId().replace(/:/g, "");
  const totalCents = slices.reduce((acc, s) => acc + s.totalHnlCents, 0);

  const BKLIT_PALETTE = [
    "#6c72ff",
    "#facc15",
    "#38bdf8",
    "#a78bfa",
    "#34d399",
    "#fb7185",
  ];

  const config = React.useMemo<ChartConfig>(() => {
    const cfg: ChartConfig = {};
    slices.forEach((s, idx) => {
      cfg[s.categoryId] = {
        label: s.categoryName,
        color: BKLIT_PALETTE[idx % BKLIT_PALETTE.length] ?? s.color,
      };
    });
    return cfg;
  }, [slices]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 items-center">
      <div className="relative">
        <ChartContainer config={config} className="h-[230px]">
          <PieChart>
            <defs>
              {slices.map((s, idx) => {
                const c = BKLIT_PALETTE[idx % BKLIT_PALETTE.length] ?? s.color;
                return (
                  <pattern
                    key={s.categoryId}
                    id={`bklit-hatch-${uid}-${idx}`}
                    width="7"
                    height="7"
                    patternUnits="userSpaceOnUse"
                    patternTransform={idx % 2 === 0 ? "rotate(45)" : "rotate(-30)"}
                  >
                    <rect width="7" height="7" fill={c} fillOpacity={0.18} />
                    <line x1="0" y1="0" x2="0" y2="7" stroke={c} strokeWidth="2.4" strokeOpacity={0.85} />
                  </pattern>
                );
              })}
            </defs>
            <Pie
              data={[...slices]}
              dataKey="totalHnlCents"
              nameKey="categoryName"
              cx="50%"
              cy="50%"
              innerRadius={58}
              outerRadius={92}
              paddingAngle={2}
              stroke="hsl(var(--card))"
              strokeWidth={2}
            >
              {slices.map((entry, idx) => {
                const solidColor = BKLIT_PALETTE[idx % BKLIT_PALETTE.length] ?? entry.color;
                // First 2 slices solid bold Bklit style; remaining slices use crisp hatched patterns
                const fill =
                  idx < 2 ? solidColor : `url(#bklit-hatch-${uid}-${idx})`;
                return <Cell key={entry.categoryId} fill={fill} />;
              })}
            </Pie>
            <ChartTooltip
              content={<ChartTooltipContent valueFormatter={(val) => fmtMoney(val, "HNL")} />}
            />
          </PieChart>
        </ChartContainer>

        {/* Centered Total Label (Bklit Fig. 02 signature) */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[11px] font-medium text-muted-foreground">Total</span>
          <span className="text-sm font-bold tabular-nums tracking-tight">
            {compactLempirasAxis(totalCents)}
          </span>
        </div>
      </div>

      <div className="space-y-2 max-h-[230px] overflow-y-auto pr-1">
        {slices.map((cat, idx) => {
          const swatch = BKLIT_PALETTE[idx % BKLIT_PALETTE.length] ?? cat.color;
          return (
            <div key={cat.categoryId} className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: swatch }}
                />
                <span className="truncate font-medium">{cat.categoryName}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0 tabular-nums">
                <span className="text-muted-foreground">{cat.percentage.toFixed(1)}%</span>
                <span className="font-semibold">{fmtMoney(cat.totalHnlCents, "HNL")}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Bklit UI Fig. 01 inspired Area Chart:
 * Smooth glowing spline curve with dotted-matrix stippled fill underneath + vertical dashed marker.
 */
export function BklitSplineAreaChart({
  data,
  series,
  showZeroLine = false,
  heightClass = "h-[260px]",
}: {
  readonly data: readonly Record<string, string | number>[];
  readonly series: readonly {
    readonly key: string;
    readonly label: string;
    readonly color: string;
    readonly dashed?: boolean;
  }[];
  readonly showZeroLine?: boolean;
  readonly heightClass?: string;
}) {
  const uid = React.useId().replace(/:/g, "");
  const config = React.useMemo<ChartConfig>(() => {
    const cfg: ChartConfig = {};
    for (const s of series) {
      cfg[s.key] = { label: s.label, color: s.color };
    }
    return cfg;
  }, [series]);

  return (
    <ChartContainer config={config} className={heightClass}>
      <AreaChart data={[...data]} margin={{ top: 14, right: 12, left: 0, bottom: 0 }}>
        <defs>
          {series.map((s) => (
            <React.Fragment key={s.key}>
              <linearGradient id={`bklit-grad-${uid}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity={0.32} />
                <stop offset="85%" stopColor={s.color} stopOpacity={0.03} />
                <stop offset="100%" stopColor={s.color} stopOpacity={0} />
              </linearGradient>
              <pattern
                id={`bklit-dots-${uid}-${s.key}`}
                width="6"
                height="6"
                patternUnits="userSpaceOnUse"
              >
                <circle cx="2" cy="2" r="0.9" fill={s.color} fillOpacity={0.34} />
              </pattern>
            </React.Fragment>
          ))}
        </defs>

        <CartesianGrid strokeDasharray="3 6" vertical={false} strokeOpacity={0.22} />
        <XAxis
          dataKey="label"
          tickLine={false}
          axisLine={false}
          minTickGap={20}
          tick={{ fontSize: 11 }}
        />
        <YAxis
          tickFormatter={compactLempirasAxis}
          tickLine={false}
          axisLine={false}
          width={62}
          tick={{ fontSize: 11 }}
        />
        {showZeroLine && (
          <ReferenceLine y={0} stroke="hsl(var(--destructive))" strokeDasharray="4 4" />
        )}
        <ChartTooltip
          cursor={{ stroke: "hsl(var(--muted-foreground))", strokeDasharray: "4 4", strokeOpacity: 0.45 }}
          content={<ChartTooltipContent valueFormatter={(val) => fmtMoney(val, "HNL")} />}
        />
        {series.length > 1 && <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />}

        {series.map((s, idx) => (
          <Area
            key={s.key}
            type="monotone"
            dataKey={s.key}
            name={s.label}
            stroke={s.color}
            strokeWidth={idx === 0 ? 2.4 : 1.7}
            strokeDasharray={s.dashed ? "5 4" : undefined}
            fill={idx === 0 ? `url(#bklit-grad-${uid}-${s.key})` : "none"}
            dot={false}
            activeDot={{ r: 5, strokeWidth: 2, fill: s.color }}
          />
        ))}
      </AreaChart>
    </ChartContainer>
  );
}
