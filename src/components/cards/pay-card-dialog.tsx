"use client";

import * as React from "react";
import { ArrowRightLeft, CreditCard as CardIcon, Info } from "lucide-react";
import { toast } from "sonner";
import { createCardPaymentAction } from "@/app/actions/moni-actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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
import type { Account } from "@/domain/finance/account";
import type { CreditCard } from "@/domain/finance/credit-card";
import {
  convertMoney,
  parseExchangeRateToScaled,
} from "@/domain/shared/exchange-rate";
import { decimalStringToCents, type Currency } from "@/domain/shared/money";
import { fmtMoney, fmtRate } from "@/lib/utils";

interface PayCardDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly accounts: readonly Account[];
  readonly cards: readonly CreditCard[];
  readonly defaultCardId?: string | null;
  readonly defaultCurrency?: Currency;
  readonly defaultAmountCents?: number | null;
  readonly today: string;
  readonly currentExchangeRateScaled: number;
}

export function PayCardDialog({
  open,
  onOpenChange,
  accounts,
  cards,
  defaultCardId,
  defaultCurrency = "HNL",
  defaultAmountCents,
  today,
  currentExchangeRateScaled,
}: PayCardDialogProps) {
  const liquidAccounts = React.useMemo(
    () => accounts.filter((a) => !a.archived && a.type !== "PUNTOS"),
    [accounts]
  );

  const [sourceAccountId, setSourceAccountId] = React.useState(liquidAccounts[0]?.id ?? "");
  const [cardId, setCardId] = React.useState(defaultCardId ?? cards[0]?.id ?? "");
  const [debtCurrency, setDebtCurrency] = React.useState<Currency>(defaultCurrency);
  const [amountInput, setAmountInput] = React.useState("");
  const [date, setDate] = React.useState(today);
  const [rateInput, setRateInput] = React.useState(fmtRate(currentExchangeRateScaled));
  const [description, setDescription] = React.useState("");
  const [errors, setErrors] = React.useState<string[]>([]);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      if (defaultCardId) setCardId(defaultCardId);
      setDebtCurrency(defaultCurrency);
      setAmountInput(
        defaultAmountCents && defaultAmountCents > 0
          ? (defaultAmountCents / 100).toFixed(2)
          : ""
      );
      setDate(today);
      setRateInput(fmtRate(currentExchangeRateScaled));
      setDescription("");
      setErrors([]);
      if (!sourceAccountId && liquidAccounts[0]) {
        setSourceAccountId(liquidAccounts[0].id);
      }
    }
  }, [
    open,
    defaultCardId,
    defaultCurrency,
    defaultAmountCents,
    today,
    currentExchangeRateScaled,
    liquidAccounts,
    sourceAccountId,
  ]);

  const selectedAccount = liquidAccounts.find((a) => a.id === sourceAccountId);
  const selectedCard = cards.find((c) => c.id === cardId);
  const isCrossCurrency =
    selectedAccount !== undefined && selectedAccount.currency !== debtCurrency;

  // Preview debit in source account currency using pure domain arithmetic
  const previewDebit = React.useMemo(() => {
    const centsRes = decimalStringToCents(amountInput);
    if (!centsRes.ok || centsRes.value <= 0 || !selectedAccount) return null;
    if (!isCrossCurrency) {
      return { amountCents: centsRes.value, currency: selectedAccount.currency };
    }
    const rateRes = parseExchangeRateToScaled(rateInput);
    if (!rateRes.ok) return null;
    const conv = convertMoney(
      { amountCents: centsRes.value, currency: debtCurrency },
      selectedAccount.currency,
      rateRes.value
    );
    return conv.ok ? conv.value : null;
  }, [amountInput, selectedAccount, isCrossCurrency, rateInput, debtCurrency]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrors([]);

    const centsRes = decimalStringToCents(amountInput);
    if (!centsRes.ok || centsRes.value <= 0) {
      setErrors(["Ingresa un monto válido mayor que cero."]);
      return;
    }

    let rateScaled: number | null = null;
    if (isCrossCurrency) {
      const rateRes = parseExchangeRateToScaled(rateInput);
      if (!rateRes.ok) {
        setErrors(rateRes.error.map((er) => er.message));
        return;
      }
      rateScaled = rateRes.value;
    }

    setSubmitting(true);
    try {
      const res = await createCardPaymentAction({
        date,
        debtAmountCents: centsRes.value,
        debtCurrency,
        sourceAccountId,
        destinationCardId: cardId,
        appliedExchangeRateScaled: rateScaled,
        description:
          description.trim() ||
          `Pago tarjeta ${selectedCard?.name ?? ""} (${debtCurrency})`,
      });
      if (!res.ok) {
        setErrors(res.errors.map((er) => er.message));
        return;
      }
      toast.success("Pago de tarjeta registrado", {
        description: `Se abonaron ${fmtMoney(centsRes.value, debtCurrency)} a ${selectedCard?.name ?? "la tarjeta"} sin contarlo como gasto.`,
      });
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CardIcon className="h-5 w-5 text-primary" />
            Pagar tarjeta de crédito
          </DialogTitle>
          <DialogDescription>
            Baja el saldo de tu cuenta origen y reduce la deuda de la tarjeta en la moneda elegida.
          </DialogDescription>
        </DialogHeader>

        <Alert>
          <Info className="h-4 w-4 text-primary" />
          <AlertDescription className="text-xs">
            <strong>Sin doble conteo:</strong> este movimiento baja tu cuenta líquida y baja tu
            deuda de tarjeta; <strong>no cuenta como gasto del período</strong> porque las compras
            ya se registraron al usar la tarjeta.
          </AlertDescription>
        </Alert>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pay-card-target">Tarjeta destino</Label>
              <Select value={cardId} onValueChange={setCardId}>
                <SelectTrigger id="pay-card-target">
                  <SelectValue placeholder="Selecciona tarjeta" />
                </SelectTrigger>
                <SelectContent>
                  {cards.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name} ({c.bank})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pay-card-source">Cuenta origen</Label>
              <Select value={sourceAccountId} onValueChange={setSourceAccountId}>
                <SelectTrigger id="pay-card-source">
                  <SelectValue placeholder="Selecciona cuenta" />
                </SelectTrigger>
                <SelectContent>
                  {liquidAccounts.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.name} ({a.currency})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="pay-card-curr">Moneda deuda</Label>
              <Select
                value={debtCurrency}
                onValueChange={(v) => setDebtCurrency(v as Currency)}
              >
                <SelectTrigger id="pay-card-curr">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="HNL">Lempiras (L)</SelectItem>
                  <SelectItem value="USD">Dólares ($)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pay-card-amount">Monto a abonar</Label>
              <Input
                id="pay-card-amount"
                inputMode="decimal"
                placeholder="0.00"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pay-card-date">Fecha</Label>
              <Input
                id="pay-card-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </div>
          </div>

          {isCrossCurrency && (
            <div className="rounded-lg border border-border bg-muted/40 p-3 space-y-2">
              <div className="flex items-center gap-2 text-xs font-medium">
                <ArrowRightLeft className="h-3.5 w-3.5 text-primary" />
                Conversión entre monedas ({debtCurrency} desde {selectedAccount?.currency})
              </div>
              <div className="grid grid-cols-2 gap-3 items-end">
                <div className="space-y-1">
                  <Label htmlFor="pay-card-rate" className="text-xs">
                    Tasa aplicada (L por $)
                  </Label>
                  <Input
                    id="pay-card-rate"
                    inputMode="decimal"
                    value={rateInput}
                    onChange={(e) => setRateInput(e.target.value)}
                  />
                </div>
                <div className="text-xs">
                  <span className="text-muted-foreground block">Se debitará de {selectedAccount?.name}:</span>
                  <span className="text-sm font-semibold tabular-nums">
                    {previewDebit ? fmtMoney(previewDebit.amountCents, previewDebit.currency) : "—"}
                  </span>
                </div>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="pay-card-desc">Descripción (opcional)</Label>
            <Input
              id="pay-card-desc"
              placeholder="Ej. Pago de estado de cuenta"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          {errors.length > 0 && (
            <Alert variant="destructive">
              <AlertDescription>
                <ul className="list-disc pl-4 space-y-0.5 text-xs">
                  {errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting} className="min-h-11 sm:min-h-10">
              {submitting ? "Registrando..." : "Registrar pago"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
