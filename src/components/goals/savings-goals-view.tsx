"use client";

import * as React from "react";
import {
  Calendar,
  CheckCircle2,
  Pencil,
  PiggyBank,
  Plus,
  Target,
  Trash2,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import {
  contributeSavingsGoalAction,
  createSavingsGoalAction,
  deleteSavingsGoalAction,
  updateSavingsGoalAction,
} from "@/app/actions/moni-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { Account } from "@/domain/finance/account";
import {
  calculateSavingsGoalMetrics,
  type SavingsGoal,
} from "@/domain/finance/savings-goal";
import { convertUsdToHnlCents } from "@/domain/shared/exchange-rate";
import { decimalStringToCents, type Currency } from "@/domain/shared/money";
import { cn, fmtDate, fmtMoney, toDecimalString } from "@/lib/utils";

interface SavingsGoalsViewProps {
  readonly goals: readonly SavingsGoal[];
  readonly accounts: readonly Account[];
  readonly today: string;
  readonly exchangeRateScaled: number;
}

const GOAL_COLORS = [
  "#0ea5e9",
  "#059669",
  "#2563eb",
  "#7c3aed",
  "#d97706",
  "#e11d48",
] as const;

type FilterTab = "ACTIVA" | "COMPLETADA" | "TODAS";

export function SavingsGoalsView({
  goals,
  accounts,
  today,
  exchangeRateScaled,
}: SavingsGoalsViewProps) {
  const [tab, setTab] = React.useState<FilterTab>("ACTIVA");
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<SavingsGoal | null>(null);
  const [contribGoal, setContribGoal] = React.useState<SavingsGoal | null>(null);
  const [contribMode, setContribMode] = React.useState<"ADD" | "WITHDRAW">("ADD");
  const [contribAmount, setContribAmount] = React.useState("");

  // Form state
  const [name, setName] = React.useState("");
  const [targetStr, setTargetStr] = React.useState("");
  const [currentStr, setCurrentStr] = React.useState("0.00");
  const [currency, setCurrency] = React.useState<Currency>("HNL");
  const [targetDate, setTargetDate] = React.useState("");
  const [linkedAccountId, setLinkedAccountId] = React.useState("NONE");
  const [color, setColor] = React.useState("#0ea5e9");
  const [notes, setNotes] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const accMap = React.useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const activeGoals = goals.filter((g) => g.status === "ACTIVA");
  const completedGoals = goals.filter((g) => g.status === "COMPLETADA");
  const filteredGoals =
    tab === "ACTIVA" ? activeGoals : tab === "COMPLETADA" ? completedGoals : goals;

  const totals = React.useMemo(() => {
    let savedHnl = 0;
    let targetHnl = 0;
    for (const g of goals) {
      const toHnl = (cents: number) => {
        if (g.currency === "HNL") return cents;
        const conv = convertUsdToHnlCents(cents, exchangeRateScaled);
        return conv.ok ? conv.value : 0;
      };
      savedHnl += toHnl(g.currentAmountCents);
      targetHnl += toHnl(g.targetAmountCents);
    }
    const percent = targetHnl > 0 ? Math.min(100, Math.round((savedHnl / targetHnl) * 1000) / 10) : 0;
    return { savedHnl, targetHnl, percent };
  }, [goals, exchangeRateScaled]);

  function openCreate() {
    setEditing(null);
    setName("");
    setTargetStr("");
    setCurrentStr("0.00");
    setCurrency("HNL");
    setTargetDate("");
    setLinkedAccountId("NONE");
    setColor("#0ea5e9");
    setNotes("");
    setFormOpen(true);
  }

  function openEdit(goal: SavingsGoal) {
    setEditing(goal);
    setName(goal.name);
    setTargetStr(toDecimalString(goal.targetAmountCents));
    setCurrentStr(toDecimalString(goal.currentAmountCents));
    setCurrency(goal.currency);
    setTargetDate(goal.targetDate ?? "");
    setLinkedAccountId(goal.linkedAccountId ?? "NONE");
    setColor(goal.color || "#0ea5e9");
    setNotes(goal.notes ?? "");
    setFormOpen(true);
  }

  async function handleSubmitGoal(e: React.FormEvent) {
    e.preventDefault();
    const targetRes = decimalStringToCents(targetStr);
    const currentRes = decimalStringToCents(currentStr || "0");
    if (!targetRes.ok || targetRes.value <= 0) {
      toast.error("Ingresa un monto objetivo válido mayor que cero.");
      return;
    }
    if (!currentRes.ok || currentRes.value < 0) {
      toast.error("Ingresa un monto ahorrado válido.");
      return;
    }

    const payload = {
      name,
      targetAmountCents: targetRes.value,
      currentAmountCents: currentRes.value,
      currency,
      targetDate: targetDate.trim() || null,
      linkedAccountId: linkedAccountId === "NONE" ? null : linkedAccountId,
      color,
      notes: notes.trim() || null,
    };

    setBusy(true);
    try {
      const res = editing
        ? await updateSavingsGoalAction({ id: editing.id, ...payload })
        : await createSavingsGoalAction(payload);
      if (!res.ok) {
        toast.error(res.errors.map((er) => er.message).join(" · "));
        return;
      }
      toast.success(editing ? "Meta actualizada" : "Meta de ahorro creada");
      setFormOpen(false);
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitContribution(e: React.FormEvent) {
    e.preventDefault();
    if (!contribGoal) return;
    const centsRes = decimalStringToCents(contribAmount);
    if (!centsRes.ok || centsRes.value <= 0) {
      toast.error("Ingresa un monto válido mayor que cero.");
      return;
    }
    const delta = contribMode === "ADD" ? centsRes.value : -centsRes.value;
    setBusy(true);
    try {
      const res = await contributeSavingsGoalAction({ id: contribGoal.id, deltaCents: delta });
      if (!res.ok) {
        toast.error(res.errors[0]?.message ?? "No se pudo actualizar la meta.");
        return;
      }
      toast.success(
        contribMode === "ADD"
          ? `Abono registrado en "${contribGoal.name}"`
          : `Retiro registrado en "${contribGoal.name}"`
      );
      setContribGoal(null);
      setContribAmount("");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(goal: SavingsGoal) {
    const res = await deleteSavingsGoalAction(goal.id);
    if (!res.ok) {
      toast.error(res.errors[0]?.message ?? "No se pudo eliminar la meta.");
      return;
    }
    toast.success(`Meta "${goal.name}" eliminada`);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Target className="h-6 w-6 text-primary" />
          Metas de ahorro
        </h1>

        <Button onClick={openCreate} className="gap-1.5 self-start sm:self-auto">
          <Plus className="h-4 w-4" />
          Nueva meta
        </Button>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Card>
          <CardHeader className="p-3.5 pb-1 sm:p-5 sm:pb-1">
            <CardDescription className="text-[11px] sm:text-xs uppercase">
              Total ahorrado
            </CardDescription>
          </CardHeader>
          <CardContent className="p-3.5 pt-1 sm:p-5 sm:pt-0">
            <p className="text-lg sm:text-xl font-bold tabular-nums text-right text-emerald-600 dark:text-emerald-400">
              {fmtMoney(totals.savedHnl, "HNL")}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="p-3.5 pb-1 sm:p-5 sm:pb-1">
            <CardDescription className="text-[11px] sm:text-xs uppercase">
              Objetivo total
            </CardDescription>
          </CardHeader>
          <CardContent className="p-3.5 pt-1 sm:p-5 sm:pt-0">
            <p className="text-lg sm:text-xl font-bold tabular-nums text-right">
              {fmtMoney(totals.targetHnl, "HNL")}
            </p>
          </CardContent>
        </Card>

        <Card className="col-span-2 sm:col-span-1">
          <CardHeader className="p-3.5 pb-1 sm:p-5 sm:pb-1">
            <CardDescription className="text-[11px] sm:text-xs uppercase">
              Progreso global
            </CardDescription>
          </CardHeader>
          <CardContent className="p-3.5 pt-1 sm:p-5 sm:pt-0 space-y-2">
            <p className="text-lg sm:text-xl font-bold tabular-nums">{totals.percent}%</p>
            <Progress value={totals.percent} className="h-2" />
          </CardContent>
        </Card>
      </div>

      {/* Filter Tabs */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as FilterTab)}>
        <TabsList>
          <TabsTrigger value="ACTIVA">Activas ({activeGoals.length})</TabsTrigger>
          <TabsTrigger value="COMPLETADA">Completadas ({completedGoals.length})</TabsTrigger>
          <TabsTrigger value="TODAS">Todas ({goals.length})</TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Goals Grid */}
      {filteredGoals.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No hay metas de ahorro en esta vista.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredGoals.map((goal) => {
            const metrics = calculateSavingsGoalMetrics(goal, today);
            const linkedAccount = goal.linkedAccountId ? accMap.get(goal.linkedAccountId) : null;
            const isCompleted = goal.status === "COMPLETADA";

            return (
              <Card key={goal.id} className="flex flex-col justify-between overflow-hidden">
                <div className="h-1.5 w-full" style={{ backgroundColor: goal.color }} />
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <CardTitle className="text-base truncate flex items-center gap-2">
                        {isCompleted && (
                          <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                        )}
                        <span className="truncate">{goal.name}</span>
                      </CardTitle>
                      {goal.notes && (
                        <p className="text-xs text-muted-foreground line-clamp-1">{goal.notes}</p>
                      )}
                    </div>
                    <Badge variant={isCompleted ? "positive" : "secondary"} className="shrink-0">
                      {metrics.progressPercent}%
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between gap-2 tabular-nums">
                      <span className="text-xl font-bold">
                        {fmtMoney(goal.currentAmountCents, goal.currency)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        de {fmtMoney(goal.targetAmountCents, goal.currency)}
                      </span>
                    </div>
                    <Progress value={metrics.progressPercent} className="h-2.5" />
                  </div>

                  <div className="space-y-1.5 text-xs text-muted-foreground">
                    {!isCompleted && (
                      <div className="flex items-center justify-between">
                        <span>Falta por ahorrar</span>
                        <span className="font-semibold text-foreground tabular-nums">
                          {fmtMoney(metrics.remainingCents, goal.currency)}
                        </span>
                      </div>
                    )}

                    {goal.targetDate && (
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          Fecha objetivo
                        </span>
                        <span
                          className={cn(
                            "font-medium",
                            metrics.isOverdue ? "text-destructive" : "text-foreground"
                          )}
                        >
                          {fmtDate(goal.targetDate)}
                          {!isCompleted && metrics.daysRemaining !== null
                            ? metrics.daysRemaining >= 0
                              ? ` (${metrics.daysRemaining} d)`
                              : " (vencida)"
                            : ""}
                        </span>
                      </div>
                    )}

                    {metrics.suggestedMonthlyCents !== null && (
                      <div className="flex items-center justify-between">
                        <span>Ahorro mensual sugerido</span>
                        <span className="font-semibold text-primary tabular-nums">
                          {fmtMoney(metrics.suggestedMonthlyCents, goal.currency)}/mes
                        </span>
                      </div>
                    )}

                    {linkedAccount && (
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1">
                          <Wallet className="h-3.5 w-3.5" />
                          Cuenta vinculada
                        </span>
                        <span className="font-medium text-foreground">{linkedAccount.name}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <Button
                      size="sm"
                      className="flex-1 gap-1.5"
                      onClick={() => {
                        setContribGoal(goal);
                        setContribMode("ADD");
                        setContribAmount("");
                      }}
                    >
                      <PiggyBank className="h-4 w-4" />
                      Abonar
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => openEdit(goal)}
                      aria-label={`Editar meta ${goal.name}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() => void handleDelete(goal)}
                      aria-label={`Eliminar meta ${goal.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create / Edit Goal Modal */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-md max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar meta" : "Nueva meta de ahorro"}</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSubmitGoal} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="goal-name">Nombre de la meta</Label>
              <Input
                id="goal-name"
                placeholder="Ej. Fondo de emergencia"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="goal-target">Monto objetivo</Label>
                <Input
                  id="goal-target"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={targetStr}
                  onChange={(e) => setTargetStr(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="goal-curr">Moneda</Label>
                <Select value={currency} onValueChange={(v) => setCurrency(v as Currency)}>
                  <SelectTrigger id="goal-curr">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="HNL">Lempiras (HNL)</SelectItem>
                    <SelectItem value="USD">Dólares (USD)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="goal-current">Ahorrado actual</Label>
                <Input
                  id="goal-current"
                  inputMode="decimal"
                  value={currentStr}
                  onChange={(e) => setCurrentStr(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="goal-date">Fecha objetivo (opcional)</Label>
                <Input
                  id="goal-date"
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="goal-acc">Cuenta vinculada (opcional)</Label>
              <Select value={linkedAccountId} onValueChange={setLinkedAccountId}>
                <SelectTrigger id="goal-acc">
                  <SelectValue placeholder="Ninguna" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NONE">Ninguna</SelectItem>
                  {accounts.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.name} ({a.currency})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Color</Label>
              <div className="flex flex-wrap gap-2">
                {GOAL_COLORS.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setColor(swatch)}
                    className={cn(
                      "h-7 w-7 rounded-full border-2 transition-transform",
                      color === swatch
                        ? "scale-110 border-foreground ring-2 ring-ring"
                        : "border-transparent"
                    )}
                    style={{ backgroundColor: swatch }}
                    aria-label={`Color ${swatch}`}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="goal-notes">Notas (opcional)</Label>
              <Textarea
                id="goal-notes"
                rows={2}
                placeholder="Ej. Aportar cada quincena"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "Guardando..." : "Guardar meta"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Quick Contribution / Withdraw Modal */}
      <Dialog open={contribGoal !== null} onOpenChange={(o) => !o && setContribGoal(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{contribGoal?.name}</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSubmitContribution} className="space-y-4">
            <Tabs
              value={contribMode}
              onValueChange={(v) => setContribMode(v as "ADD" | "WITHDRAW")}
            >
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="ADD">Abonar (+)</TabsTrigger>
                <TabsTrigger value="WITHDRAW">Retirar (−)</TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="space-y-1.5">
              <Label htmlFor="contrib-amt">
                Monto ({contribGoal?.currency})
              </Label>
              <Input
                id="contrib-amt"
                inputMode="decimal"
                placeholder="0.00"
                value={contribAmount}
                onChange={(e) => setContribAmount(e.target.value)}
                required
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setContribGoal(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "Aplicando..." : contribMode === "ADD" ? "Abonar" : "Retirar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
