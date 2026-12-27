"use client";

import * as React from "react";
import { CheckCircle2, Layers, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createCardFinancingAction,
  deleteCardFinancingAction,
  payCardFinancingInstallmentAction,
} from "@/app/actions/moni-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import {
  calculateFinancingMetrics,
  CARD_FINANCING_TYPE_LABELS,
  type CardFinancing,
  type CardFinancingType,
} from "@/domain/finance/card-financing";
import { decimalStringToCents, type Currency } from "@/domain/shared/money";
import { cn, fmtDate, fmtMoney } from "@/lib/utils";

interface CardFinancingsSectionProps {
  readonly cardId: string;
  readonly financings: readonly CardFinancing[];
  readonly today: string;
}

export function CardFinancingsSection({
  cardId,
  financings,
  today,
}: CardFinancingsSectionProps) {
  const [open, setOpen] = React.useState(false);
  const [type, setType] = React.useState<CardFinancingType>("INTRAFINANCIAMIENTO");
  const [description, setDescription] = React.useState("");
  const [currency, setCurrency] = React.useState<Currency>("HNL");
  const [principalStr, setPrincipalStr] = React.useState("");
  const [commissionStr, setCommissionStr] = React.useState("0.00");
  const [installmentStr, setInstallmentStr] = React.useState("");
  const [totalInstallmentsStr, setTotalInstallmentsStr] = React.useState("12");
  const [paidInstallmentsStr, setPaidInstallmentsStr] = React.useState("0");
  const [startDate, setStartDate] = React.useState(today);
  const [busy, setBusy] = React.useState(false);

  function openNew() {
    setType("INTRAFINANCIAMIENTO");
    setDescription("");
    setCurrency("HNL");
    setPrincipalStr("");
    setCommissionStr("0.00");
    setInstallmentStr("");
    setTotalInstallmentsStr("12");
    setPaidInstallmentsStr("0");
    setStartDate(today);
    setOpen(true);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const principalRes = decimalStringToCents(principalStr);
    const commissionRes = decimalStringToCents(commissionStr || "0");
    const installmentRes = decimalStringToCents(installmentStr);

    if (!principalRes.ok || principalRes.value <= 0) {
      toast.error("Ingresa un monto a financiar válido mayor que cero.");
      return;
    }
    if (!commissionRes.ok || commissionRes.value < 0) {
      toast.error("Revisa el monto de comisiones.");
      return;
    }
    if (!installmentRes.ok || installmentRes.value <= 0) {
      toast.error("Ingresa un valor de cuota válido mayor que cero.");
      return;
    }

    const totalInstallments = Number(totalInstallmentsStr);
    const paidInstallments = Number(paidInstallmentsStr || "0");

    setBusy(true);
    try {
      const res = await createCardFinancingAction({
        cardId,
        type,
        description,
        currency,
        principalCents: principalRes.value,
        commissionCents: commissionRes.value,
        installmentCents: installmentRes.value,
        totalInstallments,
        paidInstallments,
        startDate,
      });
      if (!res.ok) {
        toast.error(res.errors.map((er) => er.message).join(" · "));
        return;
      }
      toast.success(`${CARD_FINANCING_TYPE_LABELS[type]} registrado`);
      setOpen(false);
    } finally {
      setBusy(false);
    }
  }

  async function handlePayInstallment(f: CardFinancing) {
    const res = await payCardFinancingInstallmentAction(f.id);
    if (!res.ok) {
      toast.error(res.errors[0]?.message ?? "No se pudo registrar la cuota.");
      return;
    }
    toast.success(`Cuota registrada en "${f.description}"`);
  }

  async function handleDelete(f: CardFinancing) {
    const res = await deleteCardFinancingAction(f.id);
    if (!res.ok) {
      toast.error(res.errors[0]?.message ?? "No se pudo eliminar.");
      return;
    }
    toast.success("Financiamiento eliminado");
  }

  return (
    <>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Layers className="h-4 w-4 text-primary" />
            Financiamientos ({financings.length})
          </CardTitle>
          <Button size="sm" variant="outline" onClick={openNew} className="gap-1.5">
            <Plus className="h-3.5 w-3.5" />
            Agregar
          </Button>
        </CardHeader>

        <CardContent className="space-y-3">
          {financings.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-6">
              Sin intrafinanciamientos ni extrafinanciamientos registrados.
            </p>
          ) : (
            financings.map((f) => {
              const m = calculateFinancingMetrics(f);
              const isIntra = f.type === "INTRAFINANCIAMIENTO";
              const isPaid = f.status === "PAGADO";

              return (
                <div
                  key={f.id}
                  className={cn(
                    "rounded-xl border border-border p-3.5 space-y-3",
                    isPaid && "opacity-75"
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant={isIntra ? "warning" : "info"}
                          className="text-[10px]"
                        >
                          {CARD_FINANCING_TYPE_LABELS[f.type]}
                        </Badge>
                        <Badge variant="outline" className="text-[10px]">
                          {isIntra ? "Afecta límite" : "No afecta límite"}
                        </Badge>
                        {isPaid && (
                          <Badge variant="positive" className="text-[10px]">
                            Pagado
                          </Badge>
                        )}
                      </div>
                      <p className="font-semibold text-sm">{f.description}</p>
                      <p className="text-[11px] text-muted-foreground">
                        Inicio: {fmtDate(f.startDate)}
                      </p>
                    </div>

                    <div className="text-right tabular-nums shrink-0">
                      <p className="text-sm font-bold">
                        {fmtMoney(f.installmentCents, f.currency)}
                        <span className="text-[11px] font-normal text-muted-foreground">/cuota</span>
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Financiado: {fmtMoney(f.principalCents, f.currency)}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="text-muted-foreground">
                        {f.paidInstallments} / {f.totalInstallments} cuotas ({m.progressPercent}%)
                      </span>
                      <span className="font-medium">
                        Saldo: {fmtMoney(m.remainingBalanceCents, f.currency)}
                      </span>
                    </div>
                    <Progress value={m.progressPercent} className="h-2" />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                    <div className="flex flex-wrap items-center gap-3 text-muted-foreground tabular-nums">
                      <span>Comisiones: {fmtMoney(f.commissionCents, f.currency)}</span>
                      {isIntra && !isPaid && (
                        <span className="text-amber-600 dark:text-amber-400 font-medium">
                          Retiene límite: {fmtMoney(m.blockedLimitCents, f.currency)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {!isPaid && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 gap-1 text-xs"
                          onClick={() => void handlePayInstallment(f)}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          +1 cuota
                        </Button>
                      )}
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        onClick={() => void handleDelete(f)}
                        aria-label={`Eliminar ${f.description}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* Add Financing Modal */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Nuevo financiamiento</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleCreate} className="space-y-4">
            {/* Intra vs Extra Selector */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setType("INTRAFINANCIAMIENTO")}
                className={cn(
                  "rounded-xl border p-3 text-left transition-all",
                  type === "INTRAFINANCIAMIENTO"
                    ? "border-primary bg-primary/10 ring-1 ring-primary"
                    : "border-border bg-card hover:bg-muted"
                )}
              >
                <p className="text-xs font-bold">Intrafinanciamiento</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Consume límite de la tarjeta
                </p>
              </button>
              <button
                type="button"
                onClick={() => setType("EXTRAFINANCIAMIENTO")}
                className={cn(
                  "rounded-xl border p-3 text-left transition-all",
                  type === "EXTRAFINANCIAMIENTO"
                    ? "border-primary bg-primary/10 ring-1 ring-primary"
                    : "border-border bg-card hover:bg-muted"
                )}
              >
                <p className="text-xs font-bold">Extrafinanciamiento</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Línea aparte, no afecta límite
                </p>
              </button>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fin-desc">Descripción</Label>
              <Input
                id="fin-desc"
                placeholder="Ej. Compra de celular 12 cuotas, remodelación..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="fin-principal">Monto a financiar</Label>
                <Input
                  id="fin-principal"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={principalStr}
                  onChange={(e) => setPrincipalStr(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fin-curr">Moneda</Label>
                <Select value={currency} onValueChange={(v) => setCurrency(v as Currency)}>
                  <SelectTrigger id="fin-curr">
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
                <Label htmlFor="fin-comm">Comisiones</Label>
                <Input
                  id="fin-comm"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={commissionStr}
                  onChange={(e) => setCommissionStr(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fin-inst">Valor de cuota</Label>
                <Input
                  id="fin-inst"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={installmentStr}
                  onChange={(e) => setInstallmentStr(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="fin-total">Total cuotas</Label>
                <Input
                  id="fin-total"
                  type="number"
                  min={1}
                  max={120}
                  value={totalInstallmentsStr}
                  onChange={(e) => setTotalInstallmentsStr(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fin-paid">Cuotas pagadas</Label>
                <Input
                  id="fin-paid"
                  type="number"
                  min={0}
                  max={120}
                  value={paidInstallmentsStr}
                  onChange={(e) => setPaidInstallmentsStr(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fin-date">Fecha inicio</Label>
                <Input
                  id="fin-date"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "Guardando..." : "Guardar financiamiento"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
