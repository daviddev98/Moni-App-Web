"use client";

import * as React from "react";
import { CreditCard as CardIcon, Wallet } from "lucide-react";
import { toast } from "sonner";
import {
  createAccountAction,
  createCardAction,
} from "@/app/actions/moni-actions";
import { AccountCardSvg } from "@/components/accounts/account-card-svg";
import {
  BankLogoAndNetworkPicker,
  CardStylePicker,
} from "@/components/cards/bank-logo-picker";
import { CreditCardSvg } from "@/components/cards/credit-card-svg";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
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
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  ACCOUNT_TYPE_LABELS,
  ACCOUNT_TYPES,
  type Account,
  type AccountType,
  type CardNetwork,
  type CardStyle,
} from "@/domain/finance/account";
import { computeCardCycleDates } from "@/domain/finance/card-cycle";
import type { GlobalReminderConfig } from "@/domain/finance/card-reminders";
import { MAX_CARD_DESCRIPTION_LENGTH, type CreditCard } from "@/domain/finance/credit-card";
import { convertUsdToHnlCents } from "@/domain/shared/exchange-rate";
import { decimalStringToCents, type Currency } from "@/domain/shared/money";
import { cn, fmtDate } from "@/lib/utils";

export type ProductKind = "CUENTA" | "TARJETA";

interface ProductFormDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly defaultKind?: ProductKind;
  readonly globalReminders: GlobalReminderConfig;
  readonly today: string;
  readonly exchangeRateScaled: number;
}

function parseDaysList(raw: string): number[] | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return trimmed
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => !Number.isNaN(n));
}

export function ProductFormDialog({
  open,
  onOpenChange,
  defaultKind = "CUENTA",
  globalReminders,
  today,
  exchangeRateScaled,
}: ProductFormDialogProps) {
  const [kind, setKind] = React.useState<ProductKind>(defaultKind);

  // Shared visual & identity fields
  const [name, setName] = React.useState("");
  const [bank, setBank] = React.useState("");
  const [color, setColor] = React.useState("#0ea5e9");
  const [cardStyle, setCardStyle] = React.useState<CardStyle>("GLASS_DARK");
  const [cardNetwork, setCardNetwork] = React.useState<CardNetwork | null>("VISA");
  const [bankLogo, setBankLogo] = React.useState<string | null>(null);
  const [initDate, setInitDate] = React.useState(today);
  const [aliasesStr, setAliasesStr] = React.useState("");

  // Account-specific fields
  const [accountType, setAccountType] = React.useState<AccountType>("AHORRO");
  const [currency, setCurrency] = React.useState<Currency>("HNL");
  const [initialBalanceStr, setInitialBalanceStr] = React.useState("0.00");
  const [includeInLiquidity, setIncludeInLiquidity] = React.useState(true);

  // Credit Card-specific fields
  const [description, setDescription] = React.useState("");
  const [initHnl, setInitHnl] = React.useState("0.00");
  const [initUsd, setInitUsd] = React.useState("0.00");
  const [statementDayStr, setStatementDayStr] = React.useState("20");
  const [paymentDueDayStr, setPaymentDueDayStr] = React.useState("5");
  const [remindersEnabled, setRemindersEnabled] = React.useState(true);
  const [reminderDaysStr, setReminderDaysStr] = React.useState("");
  const [reminderForPayment, setReminderForPayment] = React.useState(true);
  const [reminderForStatement, setReminderForStatement] = React.useState(false);
  const [limitHnl, setLimitHnl] = React.useState("");
  const [limitUsd, setLimitUsd] = React.useState("");

  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setKind(defaultKind);
    setName("");
    setBank("");
    setColor(defaultKind === "TARJETA" ? "#dc2626" : "#0ea5e9");
    setCardStyle("GLASS_DARK");
    setCardNetwork("VISA");
    setBankLogo(null);
    setInitDate(today);
    setAliasesStr("");
    setAccountType("AHORRO");
    setCurrency("HNL");
    setInitialBalanceStr("0.00");
    setIncludeInLiquidity(true);
    setDescription("");
    setInitHnl("0.00");
    setInitUsd("0.00");
    setStatementDayStr("20");
    setPaymentDueDayStr("5");
    setRemindersEnabled(true);
    setReminderDaysStr("");
    setReminderForPayment(true);
    setReminderForStatement(false);
    setLimitHnl("");
    setLimitUsd("");
  }, [open, defaultKind, today]);

  const cyclePreview = React.useMemo(() => {
    const sDay = statementDayStr.trim() ? Number(statementDayStr) : null;
    const pDay = paymentDueDayStr.trim() ? Number(paymentDueDayStr) : null;
    const validS = sDay !== null && Number.isInteger(sDay) && sDay >= 1 && sDay <= 31 ? sDay : null;
    const validP = pDay !== null && Number.isInteger(pDay) && pDay >= 1 && pDay <= 31 ? pDay : null;
    return computeCardCycleDates(validS, validP, today);
  }, [statementDayStr, paymentDueDayStr, today]);

  const accPreviewCents = React.useMemo(() => {
    const res = decimalStringToCents(initialBalanceStr || "0");
    return res.ok ? res.value : 0;
  }, [initialBalanceStr]);

  const hnlPreview = React.useMemo(() => {
    const res = decimalStringToCents(initHnl || "0");
    return res.ok ? res.value : 0;
  }, [initHnl]);

  const usdPreview = React.useMemo(() => {
    const res = decimalStringToCents(initUsd || "0");
    return res.ok ? res.value : 0;
  }, [initUsd]);

  const usdHnlConv = convertUsdToHnlCents(usdPreview, exchangeRateScaled);
  const consolidatedPreview = hnlPreview + (usdHnlConv.ok ? usdHnlConv.value : 0);

  const previewAccount: Account = {
    id: "preview-acc",
    name: name.trim() || (accountType === "EFECTIVO" ? "Efectivo" : "Mi cuenta"),
    type: accountType,
    institution: accountType === "EFECTIVO" ? null : bank.trim() || null,
    currency,
    initialBalanceCents: accPreviewCents,
    initialBalanceDate: initDate,
    includeInLiquidity,
    color,
    cardStyle,
    cardNetwork: accountType === "EFECTIVO" ? null : cardNetwork,
    bankLogo: accountType === "EFECTIVO" ? null : bankLogo,
    archived: false,
    aliases: [],
  };

  const previewCard: CreditCard = {
    id: "preview-cc",
    name: name.trim() || "Mi tarjeta",
    bank: bank.trim() || "Banco",
    description: description.trim() || null,
    initialDebtHnlCents: hnlPreview,
    initialDebtUsdCents: usdPreview,
    initialBalanceDate: initDate,
    statementDay: null,
    paymentDueDay: null,
    remindersEnabled,
    reminderDaysBefore: null,
    reminderForStatement,
    reminderForPayment,
    creditLimitHnlCents: null,
    creditLimitUsdCents: null,
    color,
    cardStyle,
    cardNetwork,
    bankLogo,
    archived: false,
    aliases: [],
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const aliases = aliasesStr
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    if (kind === "CUENTA") {
      const centsRes = decimalStringToCents(initialBalanceStr);
      if (!centsRes.ok) {
        toast.error(centsRes.error[0]?.message ?? "Saldo inicial inválido");
        return;
      }
      const isCash = accountType === "EFECTIVO";
      setSaving(true);
      try {
        const res = await createAccountAction({
          name,
          type: accountType,
          institution: isCash ? null : bank || null,
          currency,
          initialBalanceCents: centsRes.value,
          initialBalanceDate: initDate,
          includeInLiquidity,
          color,
          cardStyle,
          cardNetwork: isCash ? null : cardNetwork,
          bankLogo: isCash ? null : bankLogo,
          aliases,
        });
        if (!res.ok) {
          toast.error(res.errors.map((er) => er.message).join(" · "));
          return;
        }
        toast.success("Cuenta creada");
        onOpenChange(false);
      } finally {
        setSaving(false);
      }
      return;
    }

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

    setSaving(true);
    try {
      const res = await createCardAction({
        name,
        bank,
        description: description.trim() || null,
        initialDebtHnlCents: hnlRes.value,
        initialDebtUsdCents: usdRes.value,
        initialBalanceDate: initDate,
        statementDay: statementDayStr.trim() ? Number(statementDayStr) : null,
        paymentDueDay: paymentDueDayStr.trim() ? Number(paymentDueDayStr) : null,
        remindersEnabled,
        reminderDaysBefore: parseDaysList(reminderDaysStr),
        reminderForStatement,
        reminderForPayment,
        creditLimitHnlCents: limHnlRes?.ok ? limHnlRes.value : null,
        creditLimitUsdCents: limUsdRes?.ok ? limUsdRes.value : null,
        color,
        cardStyle,
        cardNetwork,
        bankLogo,
        aliases,
      });
      if (!res.ok) {
        toast.error(res.errors.map((er) => er.message).join(" · "));
        return;
      }
      toast.success("Tarjeta creada");
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  }

  const isCashAccount = kind === "CUENTA" && accountType === "EFECTIVO";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Nuevo producto</DialogTitle>
        </DialogHeader>

        {/* Product Type Selector */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setKind("CUENTA")}
            className={cn(
              "flex items-center justify-center gap-2 rounded-xl border py-2.5 px-3 text-sm font-semibold transition-all",
              kind === "CUENTA"
                ? "border-primary bg-primary text-primary-foreground shadow-sm"
                : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <Wallet className="h-4 w-4" />
            Cuenta
          </button>
          <button
            type="button"
            onClick={() => setKind("TARJETA")}
            className={cn(
              "flex items-center justify-center gap-2 rounded-xl border py-2.5 px-3 text-sm font-semibold transition-all",
              kind === "TARJETA"
                ? "border-primary bg-primary text-primary-foreground shadow-sm"
                : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <CardIcon className="h-4 w-4" />
            Tarjeta de crédito
          </button>
        </div>

        {/* Live Card / Wallet Preview */}
        <div className="mx-auto w-full max-w-[320px]">
          {kind === "CUENTA" ? (
            <AccountCardSvg
              account={previewAccount}
              balanceCents={accPreviewCents}
              exchangeRateScaled={exchangeRateScaled}
              compact
            />
          ) : (
            <CreditCardSvg
              card={previewCard}
              debtHnlCents={hnlPreview}
              debtUsdCents={usdPreview}
              consolidatedDebtHnlCents={consolidatedPreview}
              compact
            />
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {kind === "CUENTA" ? (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="prod-name">Nombre</Label>
                  <Input
                    id="prod-name"
                    placeholder="Ej. Banpaís"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="prod-acc-type">Tipo de cuenta</Label>
                  <Select
                    value={accountType}
                    onValueChange={(v) => setAccountType(v as AccountType)}
                  >
                    <SelectTrigger id="prod-acc-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ACCOUNT_TYPES.filter((t) => t !== "PUNTOS").map((t) => (
                        <SelectItem key={t} value={t}>
                          {ACCOUNT_TYPE_LABELS[t]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {!isCashAccount && (
                  <div className="space-y-1.5">
                    <Label htmlFor="prod-bank">Banco / Institución</Label>
                    <Input
                      id="prod-bank"
                      placeholder="Opcional"
                      value={bank}
                      onChange={(e) => setBank(e.target.value)}
                    />
                  </div>
                )}
                <div className={cn("space-y-1.5", isCashAccount && "sm:col-span-2")}>
                  <Label htmlFor="prod-curr">Moneda principal</Label>
                  <Select value={currency} onValueChange={(v) => setCurrency(v as Currency)}>
                    <SelectTrigger id="prod-curr">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="HNL">Lempiras (HNL)</SelectItem>
                      <SelectItem value="USD">Dólares (USD)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="prod-cc-name">Nombre corto</Label>
                <Input
                  id="prod-cc-name"
                  placeholder="Ej. BAC1"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prod-cc-bank">Banco</Label>
                <Input
                  id="prod-cc-bank"
                  placeholder="Ej. BAC Credomatic"
                  value={bank}
                  onChange={(e) => setBank(e.target.value)}
                  required
                />
              </div>
            </div>
          )}

          {/* Shared visual pickers (hidden for cash accounts) */}
          {!isCashAccount && (
            <>
              <BankLogoAndNetworkPicker
                cardNetwork={cardNetwork}
                onCardNetworkChange={setCardNetwork}
                bankLogo={bankLogo}
                onBankLogoChange={setBankLogo}
                onSelectBankColor={(hex) => setColor(hex)}
              />

              <CardStylePicker
                cardStyle={cardStyle}
                onCardStyleChange={setCardStyle}
                color={color}
                onColorChange={setColor}
              />
            </>
          )}

          {kind === "CUENTA" ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="prod-init">Saldo inicial</Label>
                  <Input
                    id="prod-init"
                    inputMode="decimal"
                    value={initialBalanceStr}
                    onChange={(e) => setInitialBalanceStr(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="prod-date">Fecha saldo inicial</Label>
                  <Input
                    id="prod-date"
                    type="date"
                    value={initDate}
                    onChange={(e) => setInitDate(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-border p-3">
                <Label htmlFor="prod-liq" className="text-sm cursor-pointer">
                  Incluir en cálculo de liquidez
                </Label>
                <Switch
                  id="prod-liq"
                  checked={includeInLiquidity}
                  onCheckedChange={setIncludeInLiquidity}
                />
              </div>
            </>
          ) : (
            <>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="prod-cc-desc">Descripción / notas (opcional)</Label>
                  <span className="text-[11px] text-muted-foreground">
                    {description.length}/{MAX_CARD_DESCRIPTION_LENGTH}
                  </span>
                </div>
                <Textarea
                  id="prod-cc-desc"
                  rows={2}
                  maxLength={MAX_CARD_DESCRIPTION_LENGTH}
                  placeholder="Ej. Mastercard Gold"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="prod-hnl">Deuda inicial L</Label>
                  <Input
                    id="prod-hnl"
                    inputMode="decimal"
                    value={initHnl}
                    onChange={(e) => setInitHnl(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="prod-usd">Deuda inicial $</Label>
                  <Input
                    id="prod-usd"
                    inputMode="decimal"
                    value={initUsd}
                    onChange={(e) => setInitUsd(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="prod-cc-date">Fecha inicial</Label>
                  <Input
                    id="prod-cc-date"
                    type="date"
                    value={initDate}
                    onChange={(e) => setInitDate(e.target.value)}
                    required
                  />
                </div>
              </div>

              <Separator />

              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="prod-stmt">Día de corte (1–31)</Label>
                    <Input
                      id="prod-stmt"
                      type="number"
                      min={1}
                      max={31}
                      placeholder="Ej. 20"
                      value={statementDayStr}
                      onChange={(e) => setStatementDayStr(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="prod-due">Día límite de pago (1–31)</Label>
                    <Input
                      id="prod-due"
                      type="number"
                      min={1}
                      max={31}
                      placeholder="Ej. 5"
                      value={paymentDueDayStr}
                      onChange={(e) => setPaymentDueDayStr(e.target.value)}
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-accent/30 px-3 py-2 text-xs">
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
                  </div>
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-border p-3.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="prod-rem-on" className="text-sm font-medium">
                    Recordatorios activados
                  </Label>
                  <Switch
                    id="prod-rem-on"
                    checked={remindersEnabled}
                    onCheckedChange={setRemindersEnabled}
                  />
                </div>

                {remindersEnabled && (
                  <div className="space-y-3 pt-2 border-t border-border/60">
                    <div className="space-y-1.5">
                      <Label htmlFor="prod-rem-days" className="text-xs">
                        Días de anticipación (global: {globalReminders.reminderDaysBefore.join(", ")})
                      </Label>
                      <Input
                        id="prod-rem-days"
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
                  <Label htmlFor="prod-lim-hnl">Límite informativo L</Label>
                  <Input
                    id="prod-lim-hnl"
                    inputMode="decimal"
                    placeholder="Opcional"
                    value={limitHnl}
                    onChange={(e) => setLimitHnl(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="prod-lim-usd">Límite informativo $</Label>
                  <Input
                    id="prod-lim-usd"
                    inputMode="decimal"
                    placeholder="Opcional"
                    value={limitUsd}
                    onChange={(e) => setLimitUsd(e.target.value)}
                  />
                </div>
              </div>
            </>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="prod-aliases">Alias de voz (separados por coma)</Label>
            <Input
              id="prod-aliases"
              placeholder={kind === "CUENTA" ? "bp, banpais" : "bac1, bac uno"}
              value={aliasesStr}
              onChange={(e) => setAliasesStr(e.target.value)}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving
                ? "Guardando..."
                : kind === "CUENTA"
                  ? "Guardar cuenta"
                  : "Guardar tarjeta"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
