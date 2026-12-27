"use client";

import * as React from "react";
import { Archive, Bell, Calendar, CreditCard as CardIcon, Eye, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import {
  archiveCardAction,
  createCardAction,
  updateCardAction,
} from "@/app/actions/moni-actions";
import { BankLogoAndNetworkPicker } from "@/components/cards/bank-logo-picker";
import { CardReminderBadge } from "@/components/cards/card-reminder-badge";
import { BankLogoSvg, CardNetworkLogo } from "@/components/cards/card-visuals";
import { PayCardDialog } from "@/components/cards/pay-card-dialog";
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
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { Account, CardNetwork } from "@/domain/finance/account";
import { computeCardCycleDates } from "@/domain/finance/card-cycle";
import type { CardReminderEvaluation, GlobalReminderConfig } from "@/domain/finance/card-reminders";
import { MAX_CARD_DESCRIPTION_LENGTH, type CreditCard } from "@/domain/finance/credit-card";
import { TRANSACTION_TYPE_LABELS, type Transaction } from "@/domain/finance/transaction";
import { convertUsdToHnlCents } from "@/domain/shared/exchange-rate";
import { decimalStringToCents, type Currency } from "@/domain/shared/money";
import { cn, fmtDate, fmtMoney, toDecimalString } from "@/lib/utils";

export interface CardOverviewItem {
  readonly card: CreditCard;
  readonly debtHnlCents: number;
  readonly debtUsdCents: number;
  readonly consolidatedDebtHnlCents: number;
  readonly evaluation: CardReminderEvaluation;
}

interface CardsViewProps {
  readonly items: readonly CardOverviewItem[];
  readonly accounts: readonly Account[];
  readonly transactions: readonly Transaction[];
  readonly globalReminders: GlobalReminderConfig;
  readonly today: string;
  readonly exchangeRateScaled: number;
}

function parseDaysList(raw: string): number[] | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const nums = trimmed
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => !Number.isNaN(n));
  return nums;
}

export function CardsView({
  items,
  accounts,
  transactions,
  globalReminders,
  today,
  exchangeRateScaled,
}: CardsViewProps) {
  const [showArchived, setShowArchived] = React.useState(false);
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<CreditCard | null>(null);
  const [detailItem, setDetailItem] = React.useState<CardOverviewItem | null>(null);

  // Pay dialog
  const [payOpen, setPayOpen] = React.useState(false);
  const [payCardId, setPayCardId] = React.useState<string | null>(null);
  const [payCurrency, setPayCurrency] = React.useState<Currency>("HNL");
  const [payAmountCents, setPayAmountCents] = React.useState<number | null>(null);

  // Form state
  const [name, setName] = React.useState("");
  const [bank, setBank] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [initHnl, setInitHnl] = React.useState("0.00");
  const [initUsd, setInitUsd] = React.useState("0.00");
  const [initDate, setInitDate] = React.useState(today);
  const [statementDayStr, setStatementDayStr] = React.useState("");
  const [paymentDueDayStr, setPaymentDueDayStr] = React.useState("");
  const [remindersEnabled, setRemindersEnabled] = React.useState(true);
  const [reminderDaysStr, setReminderDaysStr] = React.useState("");
  const [reminderForPayment, setReminderForPayment] = React.useState(true);
  const [reminderForStatement, setReminderForStatement] = React.useState(false);
  const [limitHnl, setLimitHnl] = React.useState("");
  const [limitUsd, setLimitUsd] = React.useState("");
  const [cardNetwork, setCardNetwork] = React.useState<CardNetwork | null>(null);
  const [bankLogo, setBankLogo] = React.useState<string | null>(null);
  const [aliasesStr, setAliasesStr] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const visibleItems = items.filter((i) => (showArchived ? true : !i.card.archived));

  // Live preview of next statement and payment due dates via pure domain function!
  const cyclePreview = React.useMemo(() => {
    const sDay = statementDayStr.trim() ? Number(statementDayStr) : null;
    const pDay = paymentDueDayStr.trim() ? Number(paymentDueDayStr) : null;
    const validS = sDay !== null && Number.isInteger(sDay) && sDay >= 1 && sDay <= 31 ? sDay : null;
    const validP = pDay !== null && Number.isInteger(pDay) && pDay >= 1 && pDay <= 31 ? pDay : null;
    return computeCardCycleDates(validS, validP, today);
  }, [statementDayStr, paymentDueDayStr, today]);

  function openCreate() {
    setEditing(null);
    setName("");
    setBank("");
    setDescription("");
    setInitHnl("0.00");
    setInitUsd("0.00");
    setInitDate(today);
    setStatementDayStr("20");
    setPaymentDueDayStr("5");
    setRemindersEnabled(true);
    setReminderDaysStr("");
    setReminderForPayment(true);
    setReminderForStatement(false);
    setLimitHnl("");
    setLimitUsd("");
    setCardNetwork("VISA");
    setBankLogo(null);
    setAliasesStr("");
    setFormOpen(true);
  }

  function openEdit(card: CreditCard) {
    setEditing(card);
    setName(card.name);
    setBank(card.bank);
    setDescription(card.description ?? "");
    setInitHnl(toDecimalString(card.initialDebtHnlCents));
    setInitUsd(toDecimalString(card.initialDebtUsdCents));
    setInitDate(card.initialBalanceDate);
    setStatementDayStr(card.statementDay !== null ? String(card.statementDay) : "");
    setPaymentDueDayStr(card.paymentDueDay !== null ? String(card.paymentDueDay) : "");
    setRemindersEnabled(card.remindersEnabled);
    setReminderDaysStr(
      card.reminderDaysBefore !== null ? card.reminderDaysBefore.join(", ") : ""
    );
    setReminderForPayment(card.reminderForPayment);
    setReminderForStatement(card.reminderForStatement);
    setLimitHnl(card.creditLimitHnlCents !== null ? toDecimalString(card.creditLimitHnlCents) : "");
    setLimitUsd(card.creditLimitUsdCents !== null ? toDecimalString(card.creditLimitUsdCents) : "");
    setCardNetwork(card.cardNetwork ?? null);
    setBankLogo(card.bankLogo ?? null);
    setAliasesStr(card.aliases.join(", "));
    setFormOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const hnlRes = decimalStringToCents(initHnl || "0");
    const usdRes = decimalStringToCents(initUsd || "0");
    if (!hnlRes.ok || !usdRes.ok) {
      toast.error("Revisa los saldos iniciales en L y $.");
      return;
    }

    const limHnlRes = limitHnl.trim() ? decimalStringToCents(limitHnl) : null;
    const limUsdRes = limitUsd.trim() ? decimalStringToCents(limitUsd) : null;
    if ((limHnlRes && !limHnlRes.ok) || (limUsdRes && !limUsdRes.ok)) {
      toast.error("Revisa los límites de crédito.");
      return;
    }

    const statementDay = statementDayStr.trim() ? Number(statementDayStr) : null;
    const paymentDueDay = paymentDueDayStr.trim() ? Number(paymentDueDayStr) : null;
    const reminderDaysBefore = parseDaysList(reminderDaysStr);
    const aliases = aliasesStr
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      name,
      bank,
      description: description.trim() || null,
      initialDebtHnlCents: hnlRes.value,
      initialDebtUsdCents: usdRes.value,
      initialBalanceDate: initDate,
      statementDay,
      paymentDueDay,
      remindersEnabled,
      reminderDaysBefore,
      reminderForStatement,
      reminderForPayment,
      creditLimitHnlCents: limHnlRes?.ok ? limHnlRes.value : null,
      creditLimitUsdCents: limUsdRes?.ok ? limUsdRes.value : null,
      cardNetwork,
      bankLogo,
      aliases,
    };

    setSaving(true);
    try {
      const res = editing
        ? await updateCardAction({ id: editing.id, ...payload })
        : await createCardAction(payload);
      if (!res.ok) {
        toast.error(res.errors.map((er) => er.message).join(" · "));
        return;
      }
      toast.success(editing ? "Tarjeta actualizada" : "Tarjeta creada");
      setFormOpen(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive(card: CreditCard) {
    const res = await archiveCardAction(card.id);
    if (!res.ok) {
      toast.error(res.errors[0]?.message ?? "No se pudo archivar");
      return;
    }
    toast.success(`Tarjeta "${card.name}" archivada`);
  }

  const detailTxs = React.useMemo(() => {
    if (!detailItem) return { hnl: [] as Transaction[], usd: [] as Transaction[] };
    const id = detailItem.card.id;
    const related = transactions.filter(
      (tx) => tx.sourceCardId === id || tx.destinationCardId === id
    );
    return {
      hnl: related.filter((t) => t.currency === "HNL"),
      usd: related.filter((t) => t.currency === "USD"),
    };
  }, [detailItem, transactions]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <CardIcon className="h-6 w-6 text-primary" />
            Tarjetas de crédito
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
            <Switch checked={showArchived} onCheckedChange={setShowArchived} />
            Ver archivadas
          </label>
          <Button
            variant="secondary"
            onClick={() => {
              setPayCardId(items[0]?.card.id ?? null);
              setPayCurrency("HNL");
              setPayAmountCents(null);
              setPayOpen(true);
            }}
          >
            Pagar tarjeta
          </Button>
          <Button onClick={openCreate} className="gap-1.5">
            <Plus className="h-4 w-4" />
            Nueva tarjeta
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {visibleItems.map((item) => {
          const { card, debtHnlCents, debtUsdCents, consolidatedDebtHnlCents, evaluation } = item;
          const usdConv = convertUsdToHnlCents(debtUsdCents, exchangeRateScaled);
          const primaryEvent = evaluation.events[0];

          return (
            <Card key={card.id} className={cn("flex flex-col justify-between", card.archived && "opacity-60")}>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      {card.bankLogo && (
                        <span className="inline-flex items-center rounded-md bg-neutral-950 px-2 py-1 text-white">
                          <BankLogoSvg logo={card.bankLogo} className="h-4" />
                        </span>
                      )}
                      <CardTitle className="text-lg">{card.name}</CardTitle>
                      <Badge variant="outline" className="text-[11px]">
                        {card.bank}
                      </Badge>
                      {card.cardNetwork && (
                        <CardNetworkLogo network={card.cardNetwork} className="h-4 text-foreground" />
                      )}
                    </div>
                    {card.description && (
                      <CardDescription className="mt-1 text-xs leading-relaxed">
                        {card.description}
                      </CardDescription>
                    )}
                  </div>
                  <CardReminderBadge
                    status={evaluation.status}
                    daysRemaining={primaryEvent?.daysRemaining ?? evaluation.daysUntilNextPayment}
                  />
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                {/* Separate HNL & USD debt boxes */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-border bg-muted/30 p-3">
                    <span className="text-[11px] uppercase tracking-wide text-muted-foreground block">
                      Saldo en Lempiras
                    </span>
                    <p
                      className={cn(
                        "text-lg font-bold tabular-nums mt-0.5",
                        debtHnlCents < 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : debtHnlCents > 0
                            ? "text-destructive"
                            : "text-foreground"
                      )}
                    >
                      {debtHnlCents < 0
                        ? `Saldo a favor ${fmtMoney(Math.abs(debtHnlCents), "HNL")}`
                        : fmtMoney(debtHnlCents, "HNL")}
                    </p>
                  </div>

                  <div className="rounded-xl border border-border bg-muted/30 p-3">
                    <span className="text-[11px] uppercase tracking-wide text-muted-foreground block">
                      Saldo en Dólares
                    </span>
                    <p
                      className={cn(
                        "text-lg font-bold tabular-nums mt-0.5",
                        debtUsdCents < 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : debtUsdCents > 0
                            ? "text-destructive"
                            : "text-foreground"
                      )}
                    >
                      {debtUsdCents < 0
                        ? `Saldo a favor ${fmtMoney(Math.abs(debtUsdCents), "USD")}`
                        : fmtMoney(debtUsdCents, "USD")}
                    </p>
                    {usdConv.ok && debtUsdCents !== 0 && (
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        ≈ {fmtMoney(usdConv.value, "HNL")}
                      </span>
                    )}
                  </div>
                </div>

                {/* Consolidated total + Cycle Dates */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs rounded-lg bg-secondary/40 px-3 py-2">
                  <span className="text-muted-foreground">Deuda total consolidada:</span>
                  <span className="font-bold text-sm tabular-nums">
                    {fmtMoney(consolidatedDebtHnlCents, "HNL")}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <Calendar className="h-3.5 w-3.5 shrink-0 text-primary" />
                    <span>
                      Próximo corte:{" "}
                      <strong className="text-foreground">
                        {fmtDate(evaluation.nextStatementDate)}
                      </strong>
                      {card.statementDay ? ` (día ${card.statementDay})` : ""}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <Bell className="h-3.5 w-3.5 shrink-0 text-primary" />
                    <span>
                      Próx. pago:{" "}
                      <strong className="text-foreground">
                        {fmtDate(evaluation.nextPaymentDueDate)}
                      </strong>
                      {card.paymentDueDay ? ` (día ${card.paymentDueDay})` : ""}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    size="sm"
                    className="flex-1 min-h-10 sm:min-h-9"
                    onClick={() => {
                      setPayCardId(card.id);
                      setPayCurrency(debtHnlCents === 0 && debtUsdCents > 0 ? "USD" : "HNL");
                      setPayAmountCents(
                        debtHnlCents > 0 ? debtHnlCents : debtUsdCents > 0 ? debtUsdCents : null
                      );
                      setPayOpen(true);
                    }}
                  >
                    Pagar tarjeta
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setDetailItem(item)}>
                    <Eye className="h-3.5 w-3.5" />
                    Detalle
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => openEdit(card)}
                    aria-label={`Editar tarjeta ${card.name}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  {!card.archived && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() => void handleArchive(card)}
                      aria-label={`Archivar tarjeta ${card.name}`}
                    >
                      <Archive className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Create / Edit Credit Card Dialog with Live Cycle Preview */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-lg max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editing ? `Editar tarjeta ${editing.name}` : "Nueva tarjeta"}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cc-name">Nombre corto</Label>
                <Input
                  id="cc-name"
                  placeholder="Ej. BAC1"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cc-bank">Banco</Label>
                <Input
                  id="cc-bank"
                  placeholder="Ej. BAC Credomatic"
                  value={bank}
                  onChange={(e) => setBank(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="cc-desc">Descripción / notas (opcional)</Label>
                <span className="text-[11px] text-muted-foreground">
                  {description.length}/{MAX_CARD_DESCRIPTION_LENGTH}
                </span>
              </div>
              <Textarea
                id="cc-desc"
                rows={2}
                maxLength={MAX_CARD_DESCRIPTION_LENGTH}
                placeholder="Ej. Mastercard Gold — suscripciones digitales en dólares"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="cc-hnl">Deuda inicial L</Label>
                <Input
                  id="cc-hnl"
                  inputMode="decimal"
                  value={initHnl}
                  onChange={(e) => setInitHnl(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cc-usd">Deuda inicial $</Label>
                <Input
                  id="cc-usd"
                  inputMode="decimal"
                  value={initUsd}
                  onChange={(e) => setInitUsd(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cc-date">Fecha inicial</Label>
                <Input
                  id="cc-date"
                  type="date"
                  value={initDate}
                  onChange={(e) => setInitDate(e.target.value)}
                  required
                />
              </div>
            </div>

            <Separator />

            {/* Statement & Payment Due Days + Live Preview */}
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="cc-stmt">Día de corte (1–31)</Label>
                  <Input
                    id="cc-stmt"
                    type="number"
                    min={1}
                    max={31}
                    placeholder="Ej. 20"
                    value={statementDayStr}
                    onChange={(e) => setStatementDayStr(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cc-due">Día límite de pago (1–31)</Label>
                  <Input
                    id="cc-due"
                    type="number"
                    min={1}
                    max={31}
                    placeholder="Ej. 5"
                    value={paymentDueDayStr}
                    onChange={(e) => setPaymentDueDayStr(e.target.value)}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-border bg-accent/30 px-3 py-2.5 text-xs space-y-1">
                <p className="font-semibold text-foreground">Vista previa de próximas fechas:</p>
                <div className="flex flex-wrap gap-4 text-muted-foreground">
                  <span>
                    Próximo corte:{" "}
                    <strong className="text-foreground">
                      {fmtDate(cyclePreview.nextStatementDate)}
                    </strong>
                  </span>
                  <span>
                    Próximo pago:{" "}
                    <strong className="text-foreground">
                      {fmtDate(cyclePreview.nextPaymentDueDate)}
                    </strong>
                  </span>
                  {cyclePreview.paymentDueDateForNextStatement && (
                    <span>
                      Pago de ese corte:{" "}
                      <strong className="text-foreground">
                        {fmtDate(cyclePreview.paymentDueDateForNextStatement)}
                      </strong>
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Reminders Config */}
            <div className="space-y-3 rounded-xl border border-border p-3.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="cc-rem-on" className="text-sm font-medium">
                  Recordatorios activados
                </Label>
                <Switch
                  id="cc-rem-on"
                  checked={remindersEnabled}
                  onCheckedChange={setRemindersEnabled}
                />
              </div>

              {remindersEnabled && (
                <div className="space-y-3 pt-2 border-t border-border/60">
                  <div className="space-y-1.5">
                    <Label htmlFor="cc-rem-days" className="text-xs">
                      Días de anticipación (ej. 5, 3, 1 — dejar vacío para usar global:{" "}
                      {globalReminders.reminderDaysBefore.join(", ")})
                    </Label>
                    <Input
                      id="cc-rem-days"
                      placeholder={`Global: ${globalReminders.reminderDaysBefore.join(", ")}`}
                      value={reminderDaysStr}
                      onChange={(e) => setReminderDaysStr(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-wrap gap-5">
                    <label className="flex items-center gap-2 text-xs cursor-pointer">
                      <Switch
                        checked={reminderForPayment}
                        onCheckedChange={setReminderForPayment}
                      />
                      Avisar fecha límite de pago
                    </label>
                    <label className="flex items-center gap-2 text-xs cursor-pointer">
                      <Switch
                        checked={reminderForStatement}
                        onCheckedChange={setReminderForStatement}
                      />
                      Avisar fecha de corte
                    </label>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="cc-lim-hnl">Límite informativo L</Label>
                <Input
                  id="cc-lim-hnl"
                  inputMode="decimal"
                  placeholder="Opcional"
                  value={limitHnl}
                  onChange={(e) => setLimitHnl(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cc-lim-usd">Límite informativo $</Label>
                <Input
                  id="cc-lim-usd"
                  inputMode="decimal"
                  placeholder="Opcional"
                  value={limitUsd}
                  onChange={(e) => setLimitUsd(e.target.value)}
                />
              </div>
            </div>

            <BankLogoAndNetworkPicker
              cardNetwork={cardNetwork}
              onCardNetworkChange={setCardNetwork}
              bankLogo={bankLogo}
              onBankLogoChange={setBankLogo}
            />

            <div className="space-y-1.5">
              <Label htmlFor="cc-aliases">Alias de voz (separados por coma)</Label>
              <Input
                id="cc-aliases"
                placeholder="bac1, bac uno, la bac uno"
                value={aliasesStr}
                onChange={(e) => setAliasesStr(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Guardando..." : "Guardar tarjeta"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Card Detail Sheet */}
      <Sheet open={detailItem !== null} onOpenChange={(o) => !o && setDetailItem(null)}>
        <SheetContent className="sm:max-w-lg">
          {detailItem && (
            <>
              <SheetHeader>
                <SheetTitle className="flex items-center gap-2">
                  {detailItem.card.name}
                  <Badge variant="outline">{detailItem.card.bank}</Badge>
                </SheetTitle>
                <SheetDescription>
                  {detailItem.card.description || "Sin descripción registrada."}
                </SheetDescription>
              </SheetHeader>

              <div className="space-y-4 mt-4">
                <div className="rounded-xl border border-border bg-muted/30 p-3.5 text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Estado de recordatorio:</span>
                    <CardReminderBadge
                      status={detailItem.evaluation.status}
                      daysRemaining={detailItem.evaluation.events[0]?.daysRemaining}
                    />
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Próximo corte:</span>
                    <span className="font-medium">
                      {fmtDate(detailItem.evaluation.nextStatementDate)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Próximo límite de pago:</span>
                    <span className="font-medium">
                      {fmtDate(detailItem.evaluation.nextPaymentDueDate)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Días de anticipación:</span>
                    <span className="font-medium">
                      {detailItem.card.reminderDaysBefore
                        ? detailItem.card.reminderDaysBefore.join(", ")
                        : `Global (${globalReminders.reminderDaysBefore.join(", ")})`}
                    </span>
                  </div>
                </div>

                <Tabs defaultValue="hnl">
                  <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="hnl">Movimientos L ({detailTxs.hnl.length})</TabsTrigger>
                    <TabsTrigger value="usd">Movimientos $ ({detailTxs.usd.length})</TabsTrigger>
                  </TabsList>

                  <TabsContent value="hnl" className="space-y-2">
                    {detailTxs.hnl.length === 0 ? (
                      <p className="text-xs text-muted-foreground py-4 text-center">
                        Sin movimientos en Lempiras.
                      </p>
                    ) : (
                      detailTxs.hnl.map((tx) => (
                        <div
                          key={tx.id}
                          className={cn(
                            "rounded-lg border border-border p-2.5 text-xs flex items-center justify-between",
                            tx.status === "ANULADO" && "opacity-50 line-through"
                          )}
                        >
                          <div>
                            <p className="font-medium">{tx.description}</p>
                            <p className="text-muted-foreground">
                              {fmtDate(tx.date)} · {TRANSACTION_TYPE_LABELS[tx.type]}
                            </p>
                          </div>
                          <span className="font-semibold tabular-nums">
                            {tx.type === "PAGO_TARJETA" ? "-" : "+"}
                            {fmtMoney(tx.amountCents, "HNL")}
                          </span>
                        </div>
                      ))
                    )}
                  </TabsContent>

                  <TabsContent value="usd" className="space-y-2">
                    {detailTxs.usd.length === 0 ? (
                      <p className="text-xs text-muted-foreground py-4 text-center">
                        Sin movimientos en Dólares.
                      </p>
                    ) : (
                      detailTxs.usd.map((tx) => (
                        <div
                          key={tx.id}
                          className={cn(
                            "rounded-lg border border-border p-2.5 text-xs flex items-center justify-between",
                            tx.status === "ANULADO" && "opacity-50 line-through"
                          )}
                        >
                          <div>
                            <p className="font-medium">{tx.description}</p>
                            <p className="text-muted-foreground">
                              {fmtDate(tx.date)} · {TRANSACTION_TYPE_LABELS[tx.type]}
                            </p>
                          </div>
                          <span className="font-semibold tabular-nums">
                            {tx.type === "PAGO_TARJETA" ? "-" : "+"}
                            {fmtMoney(tx.amountCents, "USD")}
                          </span>
                        </div>
                      ))
                    )}
                  </TabsContent>
                </Tabs>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Pay Card Dialog */}
      <PayCardDialog
        open={payOpen}
        onOpenChange={setPayOpen}
        accounts={accounts}
        cards={items.filter((i) => !i.card.archived).map((i) => i.card)}
        defaultCardId={payCardId}
        defaultCurrency={payCurrency}
        defaultAmountCents={payAmountCents}
        today={today}
        currentExchangeRateScaled={exchangeRateScaled}
      />
    </div>
  );
}
