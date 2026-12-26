"use client";

import * as React from "react";
import * as RechartsPrimitive from "recharts";
import { cn } from "@/lib/utils";

export type ChartConfig = Record<
  string,
  {
    readonly label: string;
    readonly color?: string;
  }
>;

const ChartContext = React.createContext<{ config: ChartConfig } | null>(null);

export function useChartConfig(): ChartConfig {
  const ctx = React.useContext(ChartContext);
  return ctx?.config ?? {};
}

interface ChartContainerProps extends React.HTMLAttributes<HTMLDivElement> {
  readonly config: ChartConfig;
  readonly children: React.ReactElement;
}

export function ChartContainer({ config, className, children, style, ...props }: ChartContainerProps) {
  const cssVars = React.useMemo(() => {
    const vars: Record<string, string> = {};
    for (const [key, entry] of Object.entries(config)) {
      if (entry.color) {
        vars[`--color-${key}`] = entry.color;
      }
    }
    return vars;
  }, [config]);

  return (
    <ChartContext.Provider value={{ config }}>
      <div
        className={cn(
          "w-full text-xs [&_.recharts-cartesian-axis-tick_text]:fill-muted-foreground [&_.recharts-cartesian-grid_line]:stroke-border/70 [&_.recharts-legend-item-text]:!text-foreground",
          className
        )}
        style={{ ...cssVars, ...style }}
        {...props}
      >
        <RechartsPrimitive.ResponsiveContainer width="100%" height="100%">
          {children}
        </RechartsPrimitive.ResponsiveContainer>
      </div>
    </ChartContext.Provider>
  );
}

export const ChartTooltip = RechartsPrimitive.Tooltip;

interface TooltipPayloadItem {
  readonly name?: string;
  readonly dataKey?: string | number;
  readonly value?: number | string;
  readonly color?: string;
}

interface ChartTooltipContentProps {
  readonly active?: boolean;
  readonly payload?: readonly TooltipPayloadItem[];
  readonly label?: string;
  readonly valueFormatter?: (value: number, key: string) => string;
}

export function ChartTooltipContent({
  active,
  payload,
  label,
  valueFormatter,
}: ChartTooltipContentProps) {
  const config = useChartConfig();
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg">
      {label && <p className="mb-1.5 font-semibold text-foreground">{label}</p>}
      <div className="space-y-1">
        {payload.map((item, idx) => {
          const key = String(item.dataKey ?? item.name ?? idx);
          const meta = config[key];
          const numVal = typeof item.value === "number" ? item.value : Number(item.value ?? 0);
          return (
            <div key={key} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: item.color ?? meta?.color ?? "hsl(var(--chart-1))" }}
                />
                {meta?.label ?? item.name ?? key}
              </span>
              <span className="font-medium tabular-nums text-foreground">
                {valueFormatter ? valueFormatter(numVal, key) : String(item.value ?? "")}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
