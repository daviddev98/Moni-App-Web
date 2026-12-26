"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard as CardIcon,
  Landmark,
  Scale,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { confirmPlannedAction } from "@/app/actions/moni-actions";
import type { DashboardData } from "@/application/use-cases/dashboard-use-cases";
import { CardReminderBadge } from "@/components/cards/card-reminder-badge";
import { PayCardDialog } from "@/components/cards/pay-card-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Account } from "@/domain/finance/account";
import type { CardReminderEvent } from "@/domain/finance/card-reminders";
import type { CreditCard } from "@/domain/finance/credit-card";
import {
  nextMonthPeriod,
  previousMonthPeriod,
  type PeriodShortcut,
} from "@/domain/finance/period";
import type { PlannedMovement } from "@/domain/finance/projection";
import { decimalStringToCents } from "@/domain/shared/money";
import { cn, fmtDate, fmtDateShort, fmtMoney, fmtRate, toDecimalString } from "@/lib/utils";
import { DashboardCharts } from "./dashboard-charts";

interface DashboardViewProps {
  readonly data: DashboardData;
  readonly accounts: readonly Account[];
  readonly cards: readonly CreditCard[];
}

const SHORTCUTS: readonly { readonly id: PeriodShortcut; readonly label: string }[] = [
  { id: "LAST_7_DAYS", label: "Últimos 7 días" },
  { id: "THIS_MONTH", label: "Este mes" },
  { id: "LAST_MONTH", label: "Mes pasado" },
  { id: "THIS_QUARTER", label: "Trimestre" },
  { id: "THIS_YEAR", label: "Este año" },
];

export function DashboardView({ data, accounts, cards }: DashboardViewProps) {
  const router = useRouter();
  const [mode, setMode] = React.useState<"MONTH" | "RANGE">(data.period.mode);
  const [fromInput, setFromInput] = React.useState(data.period.from);
  const [toInput, setToInput] = React.useState(data.period.to);
  const [targetDateInput, setTargetDateInput] = React.useState(data.projection.targetDate);

  // Quick pay card modal state
  const [payDialogOpen, setPayDialogOpen] = React.useState(false);
  const [payTargetEvent, setPayTargetEvent] = React.useState<CardReminderEvent | null>(null);

  // Quick confirm planned modal state
  const [confirmingPlanned, setConfirmingPlanned] = React.useState<PlannedMovement | null>(null);
  const [confirmDate, setConfirmDate] = React.useState(data.today);
  const [confirmAmount, setConfirmAmount] = React.useState("");
  const [confirmBusy, setConfirmBusy] = React.useState(false);

  React.useEffect(() => {
    setMode(data.period.mode);
    setFromInput(data.period.from);
    setToInput(data.period.to);
    setTargetDateInput(data.projection.targetDate);
  }, [data.period.mode, data.period.from, data.period.to, data.projection.targetDate]);

  function navigateWithParams(params: Record<string, string>) {
    const usp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v) usp.set(k, v);
    }
    router.push(`/?${usp.toString()}`);
  }

  function goMonth(year: number, month: number) {
    navigateWithParams({
      mode: "MONTH",
      year: String(year),
      month: String(month),
      targetDate: targetDateInput,
    });
  }

  function handlePrevMonth() {
    const y = data.period.year ?? Number(data.today.slice(0, 4));
    const m = data.period.month ?? Number(data.today.slice(5, 7));
    const prev = previousMonthPeriod({ year: y, month: m });
    goMonth(prev.year!, prev.month!);
  }

  function handleNextMonth() {
    const y = data.period.year ?? Number(data.today.slice(0, 4));
    const m = data.period.month ?? Number(data.today.slice(5, 7));
    const next = nextMonthPeriod({ year: y, month: m });
    goMonth(next.year!, next.month!);
  }

  function handleCurrentMonth() {
    const y = Number(data.today.slice(0, 4));
    const m = Number(data.today.slice(5, 7));
    goMonth(y, m);
  }

  function applyCustomRange() {
    if (fromInput > toInput) {
      toast.error('La fecha "desde" no puede ser mayor que "hasta".');
      return;
    }
    navigateWithParams({
      mode: "RANGE",
      from: fromInput,
      to: toInput,
      targetDate: targetDateInput,
    });
  }

  function applyShortcut(shortcut: PeriodShortcut) {
    navigateWithParams({
      shortcut,
      targetDate: targetDateInput,
    });
  }

  function applyTargetDate(newTarget: string) {
    setTargetDateInput(newTarget);
    if (newTarget < data.today) {
      toast.error("La fecha objetivo no puede ser anterior a hoy.");
      return;
    }
    if (data.period.mode === "MONTH" && data.period.year && data.period.month) {
      navigateWithParams({
        mode: "MONTH",
        year: String(data.period.year),
        month: String(data.period.month),
        targetDate: newTarget,
      });
    } else {
      navigateWithParams({
        mode: "RANGE",
        from: data.period.from,
        to: data.period.to,
        targetDate: newTarget,
      });
    }
  }

  function openConfirmDialog(pm: PlannedMovement) {
    setConfirmingPlanned(pm);
    setConfirmDate(data.today);
    setConfirmAmount(toDecimalString(pm.amountCents));
  }

  async function submitConfirmPlanned(e: React.FormEvent) {
    e.preventDefault();
    if (!confirmingPlanned) return;
    const cents = decimalStringToCents(confirmAmount);
    if (!cents.ok || cents.value <= 0) {
      toast.error("Monto real inválido.");
      return;
    }
    setConfirmBusy(true);
    try {
      const res = await confirmPlannedAction({
        plannedMovementId: confirmingPlanned.id,
        actualDate: confirmDate,
        actualAmountCents: cents.value,
      });
      if (!res.ok) {
        toast.error(res.errors[0]?.message ?? "No se pudo confirmar.");
        return;
      }
      toast.success("Movimiento proyectado confirmado", {
        description: `Se registró ${fmtMoney(cents.value, confirmingPlanned.currency)} el ${fmtDate(confirmDate)}.`,
      });
      setConfirmingPlanned(null);
    } finally {
      setConfirmBusy(false);
    }
  }

  const { consolidation, aggregations, projection, cardReminders } = data;

  return (
    <div className="dashboard-theme space-y-6">
      {/* Page Header & Period Selector */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard financiero</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Período: <strong className="text-foreground">{data.period.label}</strong> · Tasa
            vigente:{" "}
            <Link
              href="/configuracion"
              className="underline decoration-dotted underline-offset-4 hover:text-primary font-medium tabular-nums"
            >
              L {fmtRate(consolidation.exchangeRateScaled, 4)}
            </Link>{" "}
            ({fmtDateShort(consolidation.exchangeRateDate)})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <Link href="/posicion">
              <BookOpen className="h-4 w-4" />
              Hoja de posición
            </Link>
          </Button>
          <Button
            size="sm"
            variant="secondary"
            className="gap-1.5"
            onClick={() => {
              setPayTargetEvent(null);
              setPayDialogOpen(true);
            }}
          >
            <CardIcon className="h-4 w-4" />
            Pagar tarjeta
          </Button>
        </div>
      </div>

      {/* Period Filter Bar */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <Tabs value={mode} onValueChange={(v) => setMode(v as "MONTH" | "RANGE")}>
              <TabsList>
                <TabsTrigger value="MONTH">Vista mensual</TabsTrigger>
                <TabsTrigger value="RANGE">Rango de fechas</TabsTrigger>
              </TabsList>
            </Tabs>

            {mode === "MONTH" ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  onClick={handlePrevMonth}
                  aria-label="Mes anterior"
                  className="h-9 w-9"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="min-w-36 text-center text-sm font-semibold">
                  {data.period.label}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={handleNextMonth}
                  aria-label="Mes siguiente"
                  className="h-9 w-9"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="sm" onClick={handleCurrentMonth}>
                  Mes actual
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap items-end gap-2">
                <div className="space-y-1">
                  <Label htmlFor="dash-from" className="text-xs">
                    Desde
                  </Label>
                  <Input
                    id="dash-from"
                    type="date"
                    value={fromInput}
                    onChange={(e) => setFromInput(e.target.value)}
                    className="h-9 w-36"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="dash-to" className="text-xs">
                    Hasta
                  </Label>
                  <Input
                    id="dash-to"
                    type="date"
                    value={toInput}
                    onChange={(e) => setToInput(e.target.value)}
                    className="h-9 w-36"
                  />
                </div>
                <Button size="sm" onClick={applyCustomRange} className="h-9">
                  Aplicar
                </Button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/60">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-muted-foreground mr-1">Atajos:</span>
              {SHORTCUTS.map((s) => (
                <Button
                  key={s.id}
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="h-7 px-2.5 text-xs"
                  onClick={() => applyShortcut(s.id)}
                >
                  {s.label}
                </Button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <Label htmlFor="dash-target" className="text-xs text-muted-foreground whitespace-nowrap">
                Proyectar al:
              </Label>
              <Input
                id="dash-target"
                type="date"
                min={data.today}
                value={targetDateInput}
                onChange={(e) => applyTargetDate(e.target.value)}
                className="h-8 w-36 text-xs"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 7 KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* 1. Liquidez Total */}
        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardDescription className="text-xs font-medium uppercase tracking-wide">
              Liquidez total
            </CardDescription>
            <Wallet className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold tabular-nums">
              {fmtMoney(consolidation.totalLiquidityHnlCents, "HNL")}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {consolidation.accounts.filter((a) => a.includedInLiquidity).length} cuentas activas
              {data.settings.includePointsInLiquidity ? " (incl. puntos)" : " (sin puntos)"}
            </p>
          </CardContent>
        </Card>

        {/* 2. Deuda total tarjetas */}
        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardDescription className="text-xs font-medium uppercase tracking-wide">
              Deuda total tarjetas
            </CardDescription>
            <CardIcon className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold tabular-nums text-destructive">
              {fmtMoney(consolidation.totalCardDebtConsolidatedHnlCents, "HNL")}
            </p>
            <p className="text-xs text-muted-foreground mt-1 tabular-nums">
              {fmtMoney(consolidation.totalCardDebtHnlPartCents, "HNL")} +{" "}
              <span className="font-medium text-foreground">
                {fmtMoney(consolidation.totalCardDebtUsdCents, "USD")}
              </span>
            </p>
          </CardContent>
        </Card>

        {/* 3. Posición neta actual */}
        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardDescription className="text-xs font-medium uppercase tracking-wide">
              Posición neta actual
            </CardDescription>
            <Scale className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <p
              className={cn(
                "text-2xl font-bold tabular-nums",
                consolidation.netPositionHnlCents < 0
                  ? "text-destructive"
                  : "text-emerald-600 dark:text-emerald-400"
              )}
            >
              {fmtMoney(consolidation.netPositionHnlCents, "HNL")}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Liquidez − Deuda consolidada</p>
          </CardContent>
        </Card>

        {/* 4. Posición neta proyectada */}
        <Card className="border-primary/30 bg-accent/20">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardDescription className="text-xs font-medium uppercase tracking-wide">
              Proyectado al {fmtDateShort(projection.targetDate)}
            </CardDescription>
            <TrendingUp className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <p
              className={cn(
                "text-2xl font-bold tabular-nums",
                projection.projectedNetPositionHnlCents < 0
                  ? "text-destructive"
                  : "text-emerald-600 dark:text-emerald-400"
              )}
            >
              {fmtMoney(projection.projectedNetPositionHnlCents, "HNL")}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {projection.everNegative
                ? `Alerta: baja a ${fmtMoney(projection.lowestPoint.projectedNetPositionHnlCents, "HNL")} el ${fmtDateShort(projection.lowestPoint.date)}`
                : "Se mantiene positiva en el horizonte"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Period Flow KPIs (3 columns) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {/* 5. Ingresos del período */}
        <Card>
          <CardHeader className="pb-1 flex flex-row items-center justify-between space-y-0">
            <CardDescription className="text-xs font-medium uppercase tracking-wide">
              Ingresos del período
            </CardDescription>
            <ArrowUpRight className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </CardHeader>
          <CardContent>
            <p className="text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              {fmtMoney(aggregations.totals.totalIncomeHnlCents, "HNL")}
            </p>
          </CardContent>
        </Card>

        {/* 6. Gastos del período */}
        <Card>
          <CardHeader className="pb-1 flex flex-row items-center justify-between space-y-0">
            <CardDescription className="text-xs font-medium uppercase tracking-wide">
              Gastos del período
            </CardDescription>
            <ArrowDownRight className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <p className="text-xl font-bold tabular-nums text-destructive">
              {fmtMoney(aggregations.totals.totalExpenseHnlCents, "HNL")}
            </p>
            {aggregations.totals.internalMovementsCount > 0 && (
              <p className="text-[11px] text-muted-foreground mt-1">
                Excluye {fmtMoney(aggregations.totals.totalCardPaymentsHnlCents, "HNL")} en pagos de
                tarjeta y {fmtMoney(aggregations.totals.totalTransfersHnlCents, "HNL")} en
                transferencias
              </p>
            )}
          </CardContent>
        </Card>

        {/* 7. Flujo neto del período */}
        <Card>
          <CardHeader className="pb-1 flex flex-row items-center justify-between space-y-0">
            <CardDescription className="text-xs font-medium uppercase tracking-wide">
              Flujo neto del período
            </CardDescription>
            <Landmark className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <p
              className={cn(
                "text-xl font-bold tabular-nums",
                aggregations.totals.netCashFlowHnlCents < 0
                  ? "text-destructive"
                  : "text-emerald-600 dark:text-emerald-400"
              )}
            >
              {fmtMoney(aggregations.totals.netCashFlowHnlCents, "HNL", { showSign: true })}
            </p>
            <p className="text-[11px] text-muted-foreground mt-1">Ingresos − Gastos reales</p>
          </CardContent>
        </Card>
      </div>

      {/* 4 Responsive Charts */}
      <DashboardCharts
        incomeVsExpense={aggregations.incomeVsExpenseSeries}
        expensesByCategory={aggregations.expensesByCategory}
        cardDebtEvolution={aggregations.cardDebtEvolution}
        cards={cards}
        projection={projection}
        granularity={data.period.granularity}
      />

      {/* Bottom Widgets: Upcoming Card Payments/Statements + Planned Movements */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Widget: Próximos pagos y cortes de tarjetas */}
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-2 pb-3">
            <div>
              <CardTitle>Próximos pagos y cortes de tarjetas</CardTitle>
              <CardDescription>
                Ordenados por fecha · tarjetas con saldo 0 no se marcan como vencidas
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/tarjetas">Ver todas</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {cardReminders.upcomingEvents.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                No tienes cortes ni pagos pendientes dentro de tu ventana de recordatorios.
              </div>
            ) : (
              cardReminders.upcomingEvents.map((ev) => (
                <div
                  key={`${ev.cardId}-${ev.eventType}-${ev.eventDate}`}
                  className="flex flex-col gap-3 rounded-xl border border-border bg-muted/20 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm">{ev.cardName}</span>
                      <Badge variant="outline" className="text-[11px]">
                        {ev.eventType === "PAGO" ? "Fecha límite de pago" : "Fecha de corte"}
                      </Badge>
                      <CardReminderBadge status={ev.status} daysRemaining={ev.daysRemaining} />
                    </div>
                    {ev.cardDescription && (
                      <p className="text-xs text-muted-foreground line-clamp-1">
                        {ev.cardDescription}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {fmtDate(ev.eventDate)}
                      </span>
                      <span className="tabular-nums font-medium text-foreground">
                        Saldo a cubrir: {fmtMoney(ev.amountToCoverHnlCents, "HNL")}
                        {ev.amountToCoverUsdCents > 0
                          ? ` + ${fmtMoney(ev.amountToCoverUsdCents, "USD")}`
                          : ""}
                      </span>
                    </div>
                  </div>

                  <Button
                    size="sm"
                    variant={ev.status === "VENCIDO" ? "destructive" : "default"}
                    className="shrink-0 min-h-10 sm:min-h-9"
                    onClick={() => {
                      setPayTargetEvent(ev);
                      setPayDialogOpen(true);
                    }}
                  >
                    Pagar tarjeta
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Widget: Próximos proyectados y vencidos sin confirmar */}
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-2 pb-3">
            <div>
              <CardTitle>Movimientos proyectados</CardTitle>
              <CardDescription>
                Confirma ingresos o gastos programados para pasarlos a tus movimientos reales
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/proyeccion">Gestionar</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {data.overduePlanned.length > 0 && (
              <Alert variant="warning">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle className="text-xs">
                  {data.overduePlanned.length}{" "}
                  {data.overduePlanned.length === 1
                    ? "proyectado vencido sin confirmar"
                    : "proyectados vencidos sin confirmar"}
                </AlertTitle>
                <AlertDescription className="space-y-2 pt-2">
                  {data.overduePlanned.map((pm) => (
                    <div
                      key={pm.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-background/80 px-2.5 py-2 text-xs text-foreground"
                    >
                      <div className="min-w-0">
                        <p className="font-medium truncate">{pm.description}</p>
                        <p className="text-[11px] text-muted-foreground">
                          Esperado el {fmtDate(pm.expectedDate)} ·{" "}
                          {fmtMoney(pm.amountCents, pm.currency)}
                        </p>
                      </div>
                      <Button size="sm" className="h-8 text-xs shrink-0" onClick={() => openConfirmDialog(pm)}>
                        Confirmar
                      </Button>
                    </div>
                  ))}
                </AlertDescription>
              </Alert>
            )}

            <div className="space-y-2">
              {data.upcomingPlanned.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-6">
                  No hay movimientos proyectados próximos.
                </p>
              ) : (
                data.upcomingPlanned.slice(0, 5).map((pm) => (
                  <div
                    key={pm.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border p-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-medium truncate">{pm.description}</span>
                        {pm.includeInAvailable && (
                          <Badge variant="info" className="text-[10px]">
                            En disponible
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {fmtDate(pm.expectedDate)} · {pm.type}
                        {pm.recurrence !== "NINGUNA" ? ` · ${pm.recurrence}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={cn(
                          "text-sm font-semibold tabular-nums",
                          pm.type === "INGRESO"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : pm.type === "GASTO"
                              ? "text-destructive"
                              : "text-foreground"
                        )}
                      >
                        {pm.type === "INGRESO" ? "+" : pm.type === "GASTO" ? "-" : ""}
                        {fmtMoney(pm.amountCents, pm.currency)}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs"
                        onClick={() => openConfirmDialog(pm)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Confirmar
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Quick Pay Card Dialog */}
      <PayCardDialog
        open={payDialogOpen}
        onOpenChange={setPayDialogOpen}
        accounts={accounts}
        cards={cards}
        defaultCardId={payTargetEvent?.cardId ?? null}
        defaultCurrency={
          payTargetEvent && payTargetEvent.amountToCoverHnlCents === 0 && payTargetEvent.amountToCoverUsdCents > 0
            ? "USD"
            : "HNL"
        }
        defaultAmountCents={
          payTargetEvent
            ? payTargetEvent.amountToCoverHnlCents > 0
              ? payTargetEvent.amountToCoverHnlCents
              : payTargetEvent.amountToCoverUsdCents
            : null
        }
        today={data.today}
        currentExchangeRateScaled={consolidation.exchangeRateScaled}
      />

      {/* Quick Confirm Planned Dialog */}
      <Dialog
        open={confirmingPlanned !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmingPlanned(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Confirmar movimiento proyectado</DialogTitle>
            <DialogDescription>
              {confirmingPlanned?.description} · se convertirá en un movimiento real una sola vez.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitConfirmPlanned} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="dash-conf-date">Fecha real</Label>
                <Input
                  id="dash-conf-date"
                  type="date"
                  value={confirmDate}
                  onChange={(e) => setConfirmDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="dash-conf-amount">
                  Monto real ({confirmingPlanned?.currency})
                </Label>
                <Input
                  id="dash-conf-amount"
                  inputMode="decimal"
                  value={confirmAmount}
                  onChange={(e) => setConfirmAmount(e.target.value)}
                  required
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirmingPlanned(null)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={confirmBusy}>
                {confirmBusy ? "Confirmando..." : "Confirmar ahora"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
