"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  createCardAction,
  updateCardAction,
} from "@/app/actions/moni-actions";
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
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { CardNetwork, CardStyle } from "@/domain/finance/account";
import { computeCardCycleDates } from "@/domain/finance/card-cycle";
import type { GlobalReminderConfig } from "@/domain/finance/card-reminders";
import { MAX_CARD_DESCRIPTION_LENGTH, type CreditCard } from "@/domain/finance/credit-card";
import { convertUsdToHnlCents } from "@/domain/shared/exchange-rate";
import { decimalStringToCents } from "@/domain/shared/money";
import { fmtDate, toDecimalString } from "@/lib/utils";

interface CardFormDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly editing: CreditCard | null;
  readonly globalReminders: GlobalReminderConfig;
  readonly today: string;
  readonly exchangeRateScaled: number;
  readonly previewDebtHnlCents?: number;
  readonly previewDebtUsdCents?: number;
}

function parseDaysList(raw: string): number[] | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return trimmed
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => !Number.isNaN(n));
}

export function CardFormDialog({
  open,
  onOpenChange,
  editing,
  globalReminders,
  today,
  exchangeRateScaled,
  previewDebtHnlCents,
  previewDebtUsdCents,
}: CardFormDialogProps) {
  const [name, setName] = React.useState("");
  const [bank, setBank] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [initHnl, setInitHnl] = React.useState("0.00");
  const [initUsd, setInitUsd] = React.useState("0.00");
  const [initDate, setInitDate] = React.useState(today);
  const [statementDayStr, setStatementDayStr] = React.useState("20");
  const [paymentDueDayStr, setPaymentDueDayStr] = React.useState("5");
  const [remindersEnabled, setRemindersEnabled] = React.useState(true);
  const [reminderDaysStr, setReminderDaysStr] = React.useState("");
  const [reminderForPayment, setReminderForPayment] = React.useState(true);
  const [reminderForStatement, setReminderForStatement] = React.useState(false);
  const [limitHnl, setLimitHnl] = React.useState("");
  const [limitUsd, setLimitUsd] = React.useState("");
  const [color, setColor] = React.useState("#dc2626");
  const [cardStyle, setCardStyle] = React.useState<CardStyle>("GLASS_DARK");
  const [cardNetwork, setCardNetwork] = React.useState<CardNetwork | null>("VISA");
  const [bankLogo, setBankLogo] = React.useState<string | null>(null);
  const [aliasesStr, setAliasesStr] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    if (editing) {
      setName(editing.name);
      setBank(editing.bank);
      setDescription(editing.description ?? "");
      setInitHnl(toDecimalString(editing.initialDebtHnlCents));
      setInitUsd(toDecimalString(editing.initialDebtUsdCents));
      setInitDate(editing.initialBalanceDate);
      setStatementDayStr(editing.statementDay !== null ? String(editing.statementDay) : "");
      setPaymentDueDayStr(editing.paymentDueDay !== null ? String(editing.paymentDueDay) : "");
      setRemindersEnabled(editing.remindersEnabled);
      setReminderDaysStr(
        editing.reminderDaysBefore !== null ? editing.reminderDaysBefore.join(", ") : ""
      );
      setReminderForPayment(editing.reminderForPayment);
      setReminderForStatement(editing.reminderForStatement);
      setLimitHnl(
        editing.creditLimitHnlCents !== null ? toDecimalString(editing.creditLimitHnlCents) : ""
      );
      setLimitUsd(
        editing.creditLimitUsdCents !== null ? toDecimalString(editing.creditLimitUsdCents) : ""
      );
      setColor(editing.color || "#dc2626");
      setCardStyle(editing.cardStyle ?? "GLASS_DARK");
      setCardNetwork(editing.cardNetwork ?? null);
      setBankLogo(editing.bankLogo ?? null);
      setAliasesStr(editing.aliases.join(", "));
    } else {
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
      setColor("#dc2626");
      setCardStyle("GLASS_DARK");
      setCardNetwork("VISA");
      setBankLogo(null);
      setAliasesStr("");
    }
  }, [open, editing, today]);

  const cyclePreview = React.useMemo(() => {
    const sDay = statementDayStr.trim() ? Number(statementDayStr) : null;
    const pDay = paymentDueDayStr.trim() ? Number(paymentDueDayStr) : null;
    const validS = sDay !== null && Number.isInteger(sDay) && sDay >= 1 && sDay <= 31 ? sDay : null;
    const validP = pDay !== null && Number.isInteger(pDay) && pDay >= 1 && pDay <= 31 ? pDay : null;
    return computeCardCycleDates(validS, validP, today);
  }, [statementDayStr, paymentDueDayStr, today]);

  const hnlPreview = React.useMemo(() => {
    if (editing && previewDebtHnlCents !== undefined) return previewDebtHnlCents;
    const res = decimalStringToCents(initHnl || "0");
    return res.ok ? res.value : 0;
  }, [editing, previewDebtHnlCents, initHnl]);

  const usdPreview = React.useMemo(() => {
    if (editing && previewDebtUsdCents !== undefined) return previewDebtUsdCents;
    const res = decimalStringToCents(initUsd || "0");
    return res.ok ? res.value : 0;
  }, [editing, previewDebtUsdCents, initUsd]);

  const usdHnlConv = convertUsdToHnlCents(usdPreview, exchangeRateScaled);
  const consolidatedPreview = hnlPreview + (usdHnlConv.ok ? usdHnlConv.value : 0);

  const previewCard: CreditCard = {
    id: editing?.id ?? "preview-card",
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
      color,
      cardStyle,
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
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {editing ? `Editar tarjeta ${editing.name}` : "Nueva tarjeta"}
          </DialogTitle>
        </DialogHeader>

        {/* Live Card Preview */}
        <div className="mx-auto w-full max-w-[320px]">
          <CreditCardSvg
            card={previewCard}
            debtHnlCents={hnlPreview}
            debtUsdCents={usdPreview}
            consolidatedDebtHnlCents={consolidatedPreview}
            compact
          />
        </div>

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

          <BankLogoAndNetworkPicker
            cardNetwork={cardNetwork}
            onCardNetworkChange={setCardNetwork}
            bankLogo={bankLogo}
            onBankLogoChange={setBankLogo}
            onSelectBankColor={(hex) => {
              if (!editing) setColor(hex);
            }}
          />

          <CardStylePicker
            cardStyle={cardStyle}
            onCardStyleChange={setCardStyle}
            color={color}
            onColorChange={setColor}
          />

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
              placeholder="Ej. Mastercard Gold"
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
                    Días de anticipación (global: {globalReminders.reminderDaysBefore.join(", ")})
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
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Guardando..." : "Guardar tarjeta"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
