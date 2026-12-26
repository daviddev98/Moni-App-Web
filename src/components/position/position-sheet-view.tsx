"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { BookOpen, Calendar, Printer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import type { PositionSheet } from "@/domain/finance/position-sheet";
import { cn, fmtDate, fmtDateShort, fmtMoney, fmtRate } from "@/lib/utils";

interface PositionSheetViewProps {
  readonly sheet: PositionSheet;
  readonly includePoints: boolean;
}

export function PositionSheetView({ sheet, includePoints }: PositionSheetViewProps) {
  const router = useRouter();
  const [targetDate, setTargetDate] = React.useState(sheet.targetDate);
  const [pointsOn, setPointsOn] = React.useState(includePoints);

  function updateQuery(nextTarget: string, nextPoints: boolean) {
    const usp = new URLSearchParams();
    usp.set("targetDate", nextTarget);
    usp.set("includePoints", nextPoints ? "true" : "false");
    router.push(`/posicion?${usp.toString()}`);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <BookOpen className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold tracking-tight">Hoja de posición</h1>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Corte al <strong className="text-foreground">{fmtDate(sheet.referenceDate)}</strong> ·
            Tasa USD→HNL: <strong className="tabular-nums">L {fmtRate(sheet.exchangeRateScaled, 4)}</strong>
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5">
            <Label htmlFor="pos-points" className="text-xs cursor-pointer">
              Incluir puntos
            </Label>
            <Switch
              id="pos-points"
              checked={pointsOn}
              onCheckedChange={(checked) => {
                setPointsOn(checked);
                updateQuery(targetDate, checked);
              }}
            />
          </div>

          <div className="flex items-center gap-2">
            <Label htmlFor="pos-target" className="text-xs text-muted-foreground">
              Proyectar al:
            </Label>
            <Input
              id="pos-target"
              type="date"
              min={sheet.referenceDate}
              value={targetDate}
              onChange={(e) => {
                setTargetDate(e.target.value);
                if (e.target.value >= sheet.referenceDate) {
                  updateQuery(e.target.value, pointsOn);
                }
              }}
              className="h-9 w-36 text-xs"
            />
          </div>

          <Button variant="outline" size="sm" onClick={() => window.print()} className="gap-1.5">
            <Printer className="h-4 w-4" />
            Imprimir
          </Button>
        </div>
      </div>

      {/* Notebook Two-Column Sheet (stacked on mobile, side-by-side on desktop) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* LEFT: DISPONIBLE */}
        <Card className="flex flex-col">
          <CardHeader className="pb-3 border-b border-border/60 bg-primary/10">
            <CardTitle className="text-primary">
              Disponible (Activos e ingresos incluidos)
            </CardTitle>
            <CardDescription>Cuentas líquidas, efectivo, puntos e ingresos esperados incluidos</CardDescription>
          </CardHeader>
          <CardContent className="flex-1 p-5 space-y-4">
            <div className="space-y-2.5">
              {sheet.liquidAccounts.map((acc) => (
                <div
                  key={acc.accountId}
                  className={cn(
                    "flex items-center justify-between gap-2 text-sm py-1 border-b border-dashed border-border/70",
                    !acc.includedInLiquidity && "opacity-50 line-through"
                  )}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-medium truncate">{acc.name}</span>
                    {acc.type === "PUNTOS" && (
                      <Badge variant="outline" className="text-[10px]">
                        Puntos
                      </Badge>
                    )}
                    {acc.currency === "USD" && (
                      <Badge variant="secondary" className="text-[10px] tabular-nums">
                        {fmtMoney(acc.originalBalanceCents, "USD")}
                      </Badge>
                    )}
                  </div>
                  <span className="font-semibold tabular-nums shrink-0">
                    {fmtMoney(acc.consolidatedHnlCents, "HNL")}
                  </span>
                </div>
              ))}
            </div>

            {sheet.expectedIncomesIncluded.length > 0 && (
              <div className="space-y-2 pt-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Ingresos esperados incluidos en disponible
                </p>
                {sheet.expectedIncomesIncluded.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 text-sm py-1 border-b border-dashed border-border/70"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="truncate">{item.description}</span>
                      <Badge variant="info" className="text-[10px] shrink-0">
                        {fmtDateShort(item.date)}
                      </Badge>
                    </div>
                    <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 shrink-0">
                      +{fmtMoney(item.netPositionDeltaHnlCents, "HNL")}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <Separator />

            <div className="flex items-center justify-between pt-1">
              <span className="text-base font-bold">Total disponible</span>
              <span className="text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {fmtMoney(sheet.totalAvailableHnlCents, "HNL")}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* RIGHT: TARJETAS BIMONEDA */}
        <Card className="flex flex-col">
          <CardHeader className="pb-3 border-b border-border/60 bg-destructive/5">
            <CardTitle className="text-destructive">Tarjetas de crédito (Bimoneda L y $)</CardTitle>
            <CardDescription>
              Saldos separados por moneda · dólares convertidos a L {fmtRate(sheet.exchangeRateScaled, 4)}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1 p-5 space-y-4">
            <div className="grid grid-cols-12 gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground pb-1 border-b border-border">
              <span className="col-span-4">Tarjeta</span>
              <span className="col-span-4 text-right">Saldo L</span>
              <span className="col-span-4 text-right">Saldo $</span>
            </div>

            <div className="space-y-2.5">
              {sheet.cards.map((card) => (
                <div
                  key={card.cardId}
                  className="grid grid-cols-12 gap-2 items-center text-sm py-1 border-b border-dashed border-border/70"
                >
                  <div className="col-span-4 min-w-0">
                    <span className="font-semibold block truncate">{card.name}</span>
                  </div>
                  <span
                    className={cn(
                      "col-span-4 text-right tabular-nums font-medium",
                      card.debtHnlCents < 0 && "text-emerald-600 dark:text-emerald-400"
                    )}
                  >
                    {card.debtHnlCents < 0
                      ? `A favor ${fmtMoney(Math.abs(card.debtHnlCents), "HNL")}`
                      : fmtMoney(card.debtHnlCents, "HNL")}
                  </span>
                  <span
                    className={cn(
                      "col-span-4 text-right tabular-nums font-medium",
                      card.debtUsdCents < 0 && "text-emerald-600 dark:text-emerald-400"
                    )}
                  >
                    {card.debtUsdCents < 0
                      ? `A favor ${fmtMoney(Math.abs(card.debtUsdCents), "USD")}`
                      : fmtMoney(card.debtUsdCents, "USD")}
                  </span>
                </div>
              ))}
            </div>

            <div className="rounded-xl bg-muted/40 p-3 space-y-1.5 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Subtotal en Lempiras</span>
                <span className="font-semibold tabular-nums">
                  {fmtMoney(sheet.subtotalCardsHnlCents, "HNL")}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">
                  Subtotal en Dólares ({fmtMoney(sheet.subtotalCardsUsdCents, "USD")})
                </span>
                <span className="font-semibold tabular-nums">
                  ({fmtMoney(sheet.subtotalCardsUsdInHnlCents, "HNL")})
                </span>
              </div>
            </div>

            <Separator />

            <div className="flex items-center justify-between pt-1">
              <span className="text-base font-bold">Deuda total consolidada</span>
              <span className="text-xl font-bold tabular-nums text-destructive">
                {fmtMoney(sheet.totalConsolidatedDebtHnlCents, "HNL")}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Highlighted Net Position Banner */}
      <Card
        className={cn(
          "border-2",
          sheet.isNetPositionNegative
            ? "border-destructive/60 bg-destructive/5"
            : "border-emerald-500/50 bg-emerald-500/5"
        )}
      >
        <CardContent className="p-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Posición neta = Total disponible − Deuda total consolidada
            </p>
            <p className="text-sm text-muted-foreground mt-0.5 tabular-nums">
              {fmtMoney(sheet.totalAvailableHnlCents, "HNL")} −{" "}
              {fmtMoney(sheet.totalConsolidatedDebtHnlCents, "HNL")}
            </p>
          </div>
          <p
            className={cn(
              "text-3xl font-extrabold tabular-nums",
              sheet.isNetPositionNegative
                ? "text-destructive"
                : "text-emerald-600 dark:text-emerald-400"
            )}
          >
            {fmtMoney(sheet.netPositionHnlCents, "HNL")}
          </p>
        </CardContent>
      </Card>

      {/* Future Movements & Projected Net Position */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Proyección al {fmtDateShort(sheet.targetDate)}</CardTitle>
              <CardDescription>
                Movimientos futuros con fecha hasta el {fmtDate(sheet.targetDate)} (excluyendo los
                ya incluidos arriba)
              </CardDescription>
            </div>
            <Badge variant="outline" className="gap-1">
              <Calendar className="h-3.5 w-3.5" />
              Proyectado al {fmtDateShort(sheet.targetDate)}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {sheet.futureMovements.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No hay movimientos futuros adicionales antes del {fmtDate(sheet.targetDate)}.
            </p>
          ) : (
            <div className="space-y-2">
              {sheet.futureMovements.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border/70 px-3 py-2 text-sm"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Badge variant="secondary" className="text-xs shrink-0">
                      {fmtDateShort(item.date)}
                    </Badge>
                    <span className="truncate font-medium">{item.description}</span>
                    {item.type === "PAGO_TARJETA" && (
                      <Badge variant="outline" className="text-[10px] shrink-0">
                        Sin efecto en posición neta
                      </Badge>
                    )}
                  </div>
                  <span
                    className={cn(
                      "font-semibold tabular-nums shrink-0",
                      item.netPositionDeltaHnlCents > 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : item.netPositionDeltaHnlCents < 0
                          ? "text-destructive"
                          : "text-muted-foreground"
                    )}
                  >
                    {item.netPositionDeltaHnlCents === 0
                      ? "L 0.00 (neutro)"
                      : fmtMoney(item.netPositionDeltaHnlCents, "HNL", { showSign: true })}
                  </span>
                </div>
              ))}
            </div>
          )}

          <Separator />

          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-base font-bold">
                Posición neta proyectada al {fmtDateShort(sheet.targetDate)}
              </p>
              <p className="text-xs text-muted-foreground tabular-nums">
                Variación futura acumulada:{" "}
                {fmtMoney(sheet.totalFutureDeltaHnlCents, "HNL", { showSign: true })}
              </p>
            </div>
            <p
              className={cn(
                "text-2xl font-extrabold tabular-nums",
                sheet.isProjectedNegative
                  ? "text-destructive"
                  : "text-emerald-600 dark:text-emerald-400"
              )}
            >
              {fmtMoney(sheet.projectedNetPositionHnlCents, "HNL")}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
