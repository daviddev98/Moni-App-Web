"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Plus,
  TrendingUp,
  XCircle,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import {
  cancelPlannedAction,
  confirmPlannedAction,
  createPlannedAction,
  updatePlannedAction,
} from "@/app/actions/moni-actions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { Account } from "@/domain/finance/account";
import type { Category } from "@/domain/finance/category";
import type { CreditCard } from "@/domain/finance/credit-card";
import type {
  CashFlowProjection,
  PlannedMovement,
  PlannedMovementType,
} from "@/domain/finance/projection";
import type { RecurrenceFrequency } from "@/domain/finance/recurrence";
import { decimalStringToCents, type Currency } from "@/domain/shared/money";
import { cn, fmtDate, fmtDateShort, fmtMoney, toDecimalString } from "@/lib/utils";

interface ProjectionViewProps {
  readonly projection: CashFlowProjection;
  readonly plannedMovements: readonly PlannedMovement[];
  readonly accounts: readonly Account[];
  readonly cards: readonly CreditCard[];
  readonly categories: readonly Category[];
  readonly today: string;
}

export function ProjectionView({
  projection,
  plannedMovements,
  accounts,
  cards,
  categories,
  today,
}: ProjectionViewProps) {
  const router = useRouter();
  const [targetDate, setTargetDate] = React.useState(projection.targetDate);
  const [createOpen, setCreateOpen] = React.useState(false);

  // Create form state
  const [pmType, setPmType] = React.useState<PlannedMovementType>("INGRESO");
  const [pmDate, setPmDate] = React.useState(today);
  const [pmAmount, setPmAmount] = React.useState("");
  const [pmCurrency, setPmCurrency] = React.useState<Currency>("HNL");
  const [pmSrc, setPmSrc] = React.useState(accounts[0]?.id ?? "NONE");
  const [pmDst, setPmDst] = React.useState(accounts[0]?.id ?? "NONE");
  const [pmDstCard, setPmDstCard] = React.useState(cards[0]?.id ?? "NONE");
  const [pmCat, setPmCat] = React.useState(categories.find((c) => c.kind === "INGRESO")?.id ?? "NONE");
  const [pmDesc, setPmDesc] = React.useState("");
  const [pmRecurrence, setPmRecurrence] = React.useState<RecurrenceFrequency>("NINGUNA");
  const [pmIncludeAvail, setPmIncludeAvail] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  // Confirm modal
  const [confirmTarget, setConfirmTarget] = React.useState<PlannedMovement | null>(null);
  const [confDate, setConfDate] = React.useState(today);
  const [confAmount, setConfAmount] = React.useState("");

  // Reschedule modal
  const [rescheduleTarget, setRescheduleTarget] = React.useState<PlannedMovement | null>(null);
  const [rescheduleDate, setRescheduleDate] = React.useState(today);

  const chartConfig: ChartConfig = {
    net: { label: "Posición neta proyectada", color: "hsl(var(--chart-3))" },
  };

  const chartData = React.useMemo(
    () =>
      projection.timeline.map((pt) => ({
        label: fmtDateShort(pt.date),
        net: pt.projectedNetPositionHnlCents,
      })),
    [projection.timeline]
  );

  const pendingList = plannedMovements.filter((p) => p.status === "PENDIENTE");
  const overdueList = pendingList.filter((p) => p.expectedDate < today);
  const futureList = pendingList.filter((p) => p.expectedDate >= today);
  const historyList = plannedMovements.filter((p) => p.status !== "PENDIENTE");

  function handleTargetChange(next: string) {
    setTargetDate(next);
    if (next >= today) {
      router.push(`/proyeccion?targetDate=${next}`);
    }
  }

  async function handleCreatePlanned(e: React.FormEvent) {
    e.preventDefault();
    const cents = decimalStringToCents(pmAmount);
    if (!cents.ok || cents.value <= 0) {
      toast.error("Ingresa un monto válido mayor que cero.");
      return;
    }
    setBusy(true);
    try {
      const res = await createPlannedAction({
        expectedDate: pmDate,
        type: pmType,
        amountCents: cents.value,
        currency: pmCurrency,
        sourceAccountId:
          pmType === "GASTO" || pmType === "PAGO_TARJETA" || pmType === "TRANSFERENCIA"
            ? pmSrc !== "NONE"
              ? pmSrc
              : null
            : null,
        destinationAccountId:
          pmType === "INGRESO" || pmType === "TRANSFERENCIA"
            ? pmDst !== "NONE"
              ? pmDst
              : null
            : null,
        destinationCardId: pmType === "PAGO_TARJETA" && pmDstCard !== "NONE" ? pmDstCard : null,
        categoryId:
          (pmType === "INGRESO" || pmType === "GASTO") && pmCat !== "NONE" ? pmCat : null,
        description: pmDesc,
        includeInAvailable: pmIncludeAvail,
        recurrence: pmRecurrence,
      });
      if (!res.ok) {
        toast.error(res.errors.map((er) => er.message).join(" · "));
        return;
      }
      toast.success("Movimiento proyectado creado");
      setCreateOpen(false);
      setPmAmount("");
      setPmDesc("");
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirm(e: React.FormEvent) {
    e.preventDefault();
    if (!confirmTarget) return;
    const cents = decimalStringToCents(confAmount);
    if (!cents.ok || cents.value <= 0) {
      toast.error("Monto real inválido.");
      return;
    }
    setBusy(true);
    try {
      const res = await confirmPlannedAction({
        plannedMovementId: confirmTarget.id,
        actualDate: confDate,
        actualAmountCents: cents.value,
      });
      if (!res.ok) {
        toast.error(res.errors[0]?.message ?? "No se pudo confirmar");
        return;
      }
      toast.success("Proyectado confirmado y convertido en movimiento real");
      setConfirmTarget(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleReschedule(e: React.FormEvent) {
    e.preventDefault();
    if (!rescheduleTarget) return;
    setBusy(true);
    try {
      const res = await updatePlannedAction(rescheduleTarget.id, {
        expectedDate: rescheduleDate,
      });
      if (!res.ok) {
        toast.error(res.errors[0]?.message ?? "No se pudo reprogramar");
        return;
      }
      toast.success("Fecha reprogramada");
      setRescheduleTarget(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel(id: string) {
    const res = await cancelPlannedAction(id);
    if (!res.ok) {
      toast.error(res.errors[0]?.message ?? "No se pudo cancelar");
      return;
    }
    toast.success("Proyectado cancelado");
  }

  const filteredCats = categories.filter((c) =>
    pmType === "INGRESO" ? c.kind === "INGRESO" : c.kind === "GASTO"
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <TrendingUp className="h-6 w-6 text-primary" />
            Proyección de flujo de caja
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Proyecta tu posición neta día a día y confirma ingresos o gastos al concretarse
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <Label htmlFor="proj-target" className="text-xs text-muted-foreground">
              Fecha objetivo:
            </Label>
            <Input
              id="proj-target"
              type="date"
              min={today}
              value={targetDate}
              onChange={(e) => handleTargetChange(e.target.value)}
              className="h-9 w-36 text-xs"
            />
          </div>
          <Button onClick={() => setCreateOpen(true)} className="gap-1.5">
            <Plus className="h-4 w-4" />
            Nuevo proyectado
          </Button>
        </div>
      </div>

      {/* KPIs */}
      <div className="dashboard-theme space-y-6">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="text-xs uppercase">Posición neta hoy</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-xl font-bold tabular-nums">
              {fmtMoney(projection.currentNetPositionHnlCents, "HNL")}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="text-xs uppercase">Incluidos en disponible</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              {fmtMoney(projection.includedInAvailableHnlCents, "HNL", { showSign: true })}
            </p>
          </CardContent>
        </Card>

        <Card className="border-primary/40 bg-accent/20">
          <CardHeader className="pb-1">
            <CardDescription className="text-xs uppercase">
              Proyectado al {fmtDateShort(projection.targetDate)}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p
              className={cn(
                "text-xl font-bold tabular-nums",
                projection.projectedNetPositionHnlCents < 0
                  ? "text-destructive"
                  : "text-emerald-600 dark:text-emerald-400"
              )}
            >
              {fmtMoney(projection.projectedNetPositionHnlCents, "HNL")}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="text-xs uppercase">Punto más bajo</CardDescription>
          </CardHeader>
          <CardContent>
            <p
              className={cn(
                "text-xl font-bold tabular-nums",
                projection.lowestPoint.isNegative ? "text-destructive" : "text-foreground"
              )}
            >
              {fmtMoney(projection.lowestPoint.projectedNetPositionHnlCents, "HNL")}
            </p>
            <p className="text-xs text-muted-foreground">
              el {fmtDate(projection.lowestPoint.date)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Overdue Unconfirmed Alert */}
      {overdueList.length > 0 && (
        <Alert variant="warning">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Proyectados vencidos sin confirmar ({overdueList.length})</AlertTitle>
          <AlertDescription className="space-y-2 pt-2">
            {overdueList.map((pm) => (
              <div
                key={pm.id}
                className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-lg bg-background/85 p-3 text-foreground"
              >
                <div>
                  <p className="font-semibold text-sm">{pm.description}</p>
                  <p className="text-xs text-muted-foreground">
                    Esperado el {fmtDate(pm.expectedDate)} · {pm.type} ·{" "}
                    {fmtMoney(pm.amountCents, pm.currency)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    size="sm"
                    onClick={() => {
                      setConfirmTarget(pm);
                      setConfDate(today);
                      setConfAmount(toDecimalString(pm.amountCents));
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Confirmar
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setRescheduleTarget(pm);
                      setRescheduleDate(today);
                    }}
                  >
                    <CalendarClock className="h-3.5 w-3.5" />
                    Reprogramar
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive"
                    onClick={() => void handleCancel(pm.id)}
                  >
                    <XCircle className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </AlertDescription>
        </Alert>
      )}

      {/* Daily Projection Chart */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Línea de proyección acumulada</CardTitle>
          <CardDescription>
            Evolución diaria de tu posición neta desde hoy hasta {fmtDate(projection.targetDate)}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={chartConfig} className="h-[260px]">
            <AreaChart data={chartData} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
              <defs>
                <linearGradient id="projFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="hsl(var(--chart-3))" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="hsl(var(--chart-3))" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={16} />
              <YAxis
                tickFormatter={(v: number) => `L ${(v / 100000).toFixed(0)}k`}
                tickLine={false}
                axisLine={false}
                width={58}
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
                fill="url(#projFill)"
              />
            </AreaChart>
          </ChartContainer>
        </CardContent>
      </Card>
      </div>

      {/* Pending Planned List + Confirmed/Cancelled History */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Proyectados pendientes ({futureList.length})</CardTitle>
            <CardDescription>Incluye recurrentes mensuales y quincenales</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {futureList.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">
                Sin movimientos proyectados futuros.
              </p>
            ) : (
              futureList.map((pm) => (
                <div
                  key={pm.id}
                  className="rounded-xl border border-border p-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-sm">{pm.description}</span>
                      {pm.includeInAvailable && (
                        <Badge variant="info" className="text-[10px]">
                          En disponible
                        </Badge>
                      )}
                      {pm.recurrence !== "NINGUNA" && (
                        <Badge variant="secondary" className="text-[10px]">
                          {pm.recurrence}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {fmtDate(pm.expectedDate)} · {pm.type}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span
                      className={cn(
                        "font-bold text-sm tabular-nums",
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
                      onClick={() => {
                        setConfirmTarget(pm);
                        setConfDate(today);
                        setConfAmount(toDecimalString(pm.amountCents));
                      }}
                    >
                      Confirmar
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() => void handleCancel(pm.id)}
                      aria-label={`Cancelar ${pm.description}`}
                    >
                      <XCircle className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Eventos en el horizonte ({projection.projectedFutureItems.length})</CardTitle>
            <CardDescription>
              Incluye ocurrencias expandidas por recurrencia hasta {fmtDate(projection.targetDate)}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {projection.projectedFutureItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-border/70 px-3 py-2 text-xs"
              >
                <div className="min-w-0 flex items-center gap-2">
                  <Badge variant="outline" className="shrink-0">
                    {fmtDateShort(item.date)}
                  </Badge>
                  <span className="truncate font-medium">{item.description}</span>
                  {item.isRecurrenceOccurrence && (
                    <Badge variant="secondary" className="text-[10px]">
                      Recurrente
                    </Badge>
                  )}
                </div>
                <span className="font-semibold tabular-nums shrink-0">
                  {item.netPositionDeltaHnlCents === 0
                    ? "Neutro"
                    : fmtMoney(item.netPositionDeltaHnlCents, "HNL", { showSign: true })}
                </span>
              </div>
            ))}

            {historyList.length > 0 && (
              <div className="pt-4 space-y-1.5">
                <p className="text-xs font-semibold uppercase text-muted-foreground">
                  Historial confirmados / cancelados
                </p>
                {historyList.slice(0, 5).map((pm) => (
                  <div
                    key={pm.id}
                    className="flex items-center justify-between text-xs text-muted-foreground py-1"
                  >
                    <span className="truncate">{pm.description}</span>
                    <Badge
                      variant={pm.status === "CONFIRMADO" ? "positive" : "secondary"}
                      className="text-[10px]"
                    >
                      {pm.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Create Planned Movement Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Nuevo movimiento proyectado</DialogTitle>
            <DialogDescription>
              No altera tus ingresos ni gastos reales hasta que lo confirmes.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreatePlanned} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pm-type">Tipo</Label>
                <Select
                  value={pmType}
                  onValueChange={(v) => setPmType(v as PlannedMovementType)}
                >
                  <SelectTrigger id="pm-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="INGRESO">Ingreso</SelectItem>
                    <SelectItem value="GASTO">Gasto</SelectItem>
                    <SelectItem value="PAGO_TARJETA">Pago de tarjeta</SelectItem>
                    <SelectItem value="TRANSFERENCIA">Transferencia</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pm-date">Fecha esperada</Label>
                <Input
                  id="pm-date"
                  type="date"
                  value={pmDate}
                  onChange={(e) => setPmDate(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pm-amt">Monto</Label>
                <Input
                  id="pm-amt"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={pmAmount}
                  onChange={(e) => setPmAmount(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pm-curr">Moneda</Label>
                <Select value={pmCurrency} onValueChange={(v) => setPmCurrency(v as Currency)}>
                  <SelectTrigger id="pm-curr">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="HNL">Lempiras (L)</SelectItem>
                    <SelectItem value="USD">Dólares ($)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {pmType !== "INGRESO" && (
                <div className="space-y-1.5">
                  <Label>Cuenta origen</Label>
                  <Select value={pmSrc} onValueChange={setPmSrc}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {accounts.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.name} ({a.currency})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {(pmType === "INGRESO" || pmType === "TRANSFERENCIA") && (
                <div className="space-y-1.5">
                  <Label>Cuenta destino</Label>
                  <Select value={pmDst} onValueChange={setPmDst}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {accounts.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.name} ({a.currency})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {pmType === "PAGO_TARJETA" && (
                <div className="space-y-1.5">
                  <Label>Tarjeta destino</Label>
                  <Select value={pmDstCard} onValueChange={setPmDstCard}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {cards.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {(pmType === "INGRESO" || pmType === "GASTO") && (
                <div className="space-y-1.5">
                  <Label>Categoría</Label>
                  <Select value={pmCat} onValueChange={setPmCat}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {filteredCats.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="space-y-1.5">
                <Label>Recurrencia</Label>
                <Select
                  value={pmRecurrence}
                  onValueChange={(v) => setPmRecurrence(v as RecurrenceFrequency)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NINGUNA">Único</SelectItem>
                    <SelectItem value="MENSUAL">Mensual</SelectItem>
                    <SelectItem value="QUINCENAL">Quincenal</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pm-desc">Descripción</Label>
              <Input
                id="pm-desc"
                placeholder="Ej. Pago cliente 6-Ene"
                value={pmDesc}
                onChange={(e) => setPmDesc(e.target.value)}
                required
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <div>
                <Label htmlFor="pm-inc-avail" className="text-sm cursor-pointer">
                  Incluir en disponible actual
                </Label>
                <p className="text-xs text-muted-foreground">
                  Como la quincena cercana del cuaderno (no se sumará dos veces en la proyección).
                </p>
              </div>
              <Switch
                id="pm-inc-avail"
                checked={pmIncludeAvail}
                onCheckedChange={setPmIncludeAvail}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "Guardando..." : "Guardar proyectado"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirm Planned Dialog */}
      <Dialog open={confirmTarget !== null} onOpenChange={(o) => !o && setConfirmTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Confirmar movimiento proyectado</DialogTitle>
            <DialogDescription>
              Ajusta fecha o monto real si difieren de lo estimado.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirm} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pc-date">Fecha real</Label>
                <Input
                  id="pc-date"
                  type="date"
                  value={confDate}
                  onChange={(e) => setConfDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pc-amt">Monto real ({confirmTarget?.currency})</Label>
                <Input
                  id="pc-amt"
                  inputMode="decimal"
                  value={confAmount}
                  onChange={(e) => setConfAmount(e.target.value)}
                  required
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setConfirmTarget(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                Confirmar y registrar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reschedule Dialog */}
      <Dialog open={rescheduleTarget !== null} onOpenChange={(o) => !o && setRescheduleTarget(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Reprogramar fecha esperada</DialogTitle>
            <DialogDescription>{rescheduleTarget?.description}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReschedule} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="rs-date">Nueva fecha esperada</Label>
              <Input
                id="rs-date"
                type="date"
                value={rescheduleDate}
                onChange={(e) => setRescheduleDate(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRescheduleTarget(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                Guardar fecha
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
