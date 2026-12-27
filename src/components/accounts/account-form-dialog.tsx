"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  createAccountAction,
  updateAccountAction,
} from "@/app/actions/moni-actions";
import { AccountCardSvg } from "@/components/accounts/account-card-svg";
import {
  BankLogoAndNetworkPicker,
  CardStylePicker,
} from "@/components/cards/bank-logo-picker";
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
import { Switch } from "@/components/ui/switch";
import {
  ACCOUNT_TYPE_LABELS,
  ACCOUNT_TYPES,
  type Account,
  type AccountType,
  type CardNetwork,
  type CardStyle,
} from "@/domain/finance/account";
import { decimalStringToCents, type Currency } from "@/domain/shared/money";
import { cn, toDecimalString } from "@/lib/utils";

interface AccountFormDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly editing: Account | null;
  readonly today: string;
  readonly exchangeRateScaled: number;
  readonly previewBalanceCents?: number;
}

export function AccountFormDialog({
  open,
  onOpenChange,
  editing,
  today,
  exchangeRateScaled,
  previewBalanceCents,
}: AccountFormDialogProps) {
  const [name, setName] = React.useState("");
  const [type, setType] = React.useState<AccountType>("AHORRO");
  const [institution, setInstitution] = React.useState("");
  const [currency, setCurrency] = React.useState<Currency>("HNL");
  const [initialStr, setInitialStr] = React.useState("0.00");
  const [initialDate, setInitialDate] = React.useState(today);
  const [includeInLiquidity, setIncludeInLiquidity] = React.useState(true);
  const [color, setColor] = React.useState("#0ea5e9");
  const [cardStyle, setCardStyle] = React.useState<CardStyle>("GLASS_DARK");
  const [cardNetwork, setCardNetwork] = React.useState<CardNetwork | null>("VISA");
  const [bankLogo, setBankLogo] = React.useState<string | null>(null);
  const [aliasesStr, setAliasesStr] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    if (editing) {
      setName(editing.name);
      setType(editing.type);
      setInstitution(editing.institution ?? "");
      setCurrency(editing.currency);
      setInitialStr(toDecimalString(editing.initialBalanceCents));
      setInitialDate(editing.initialBalanceDate);
      setIncludeInLiquidity(editing.includeInLiquidity);
      setColor(editing.color || "#0ea5e9");
      setCardStyle(editing.cardStyle ?? "GLASS_DARK");
      setCardNetwork(editing.cardNetwork ?? null);
      setBankLogo(editing.bankLogo ?? null);
      setAliasesStr(editing.aliases.join(", "));
    } else {
      setName("");
      setType("AHORRO");
      setInstitution("");
      setCurrency("HNL");
      setInitialStr("0.00");
      setInitialDate(today);
      setIncludeInLiquidity(true);
      setColor("#0ea5e9");
      setCardStyle("GLASS_DARK");
      setCardNetwork("VISA");
      setBankLogo(null);
      setAliasesStr("");
    }
  }, [open, editing, today]);

  const parsedPreviewCents = React.useMemo(() => {
    if (editing && previewBalanceCents !== undefined) return previewBalanceCents;
    const res = decimalStringToCents(initialStr || "0");
    return res.ok ? res.value : 0;
  }, [editing, previewBalanceCents, initialStr]);

  const previewAccount: Account = {
    id: editing?.id ?? "preview",
    name: name.trim() || (type === "EFECTIVO" ? "Efectivo" : "Mi cuenta"),
    type,
    institution: type === "EFECTIVO" ? null : institution.trim() || null,
    currency,
    initialBalanceCents: parsedPreviewCents,
    initialBalanceDate: initialDate,
    includeInLiquidity,
    color,
    cardStyle,
    cardNetwork: type === "EFECTIVO" ? null : cardNetwork,
    bankLogo: type === "EFECTIVO" ? null : bankLogo,
    archived: false,
    aliases: [],
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const centsRes = decimalStringToCents(initialStr);
    if (!centsRes.ok) {
      toast.error(centsRes.error[0]?.message ?? "Saldo inicial inválido");
      return;
    }

    const aliases = aliasesStr
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const isCash = type === "EFECTIVO";

    setSaving(true);
    try {
      const payload = {
        name,
        type,
        institution: isCash ? null : institution || null,
        currency,
        initialBalanceCents: centsRes.value,
        initialBalanceDate: initialDate,
        includeInLiquidity,
        color,
        cardStyle,
        cardNetwork: isCash ? null : cardNetwork,
        bankLogo: isCash ? null : bankLogo,
        aliases,
      };

      const res = editing
        ? await updateAccountAction({ id: editing.id, ...payload })
        : await createAccountAction(payload);

      if (!res.ok) {
        toast.error(res.errors.map((er) => er.message).join(" · "));
        return;
      }
      toast.success(editing ? "Cuenta actualizada" : "Cuenta creada");
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? "Editar cuenta" : "Nueva cuenta"}</DialogTitle>
        </DialogHeader>

        {/* Live Card / Wallet Preview */}
        <div className="mx-auto w-full max-w-[320px]">
          <AccountCardSvg
            account={previewAccount}
            balanceCents={parsedPreviewCents}
            exchangeRateScaled={exchangeRateScaled}
            compact
          />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="acc-name">Nombre</Label>
              <Input
                id="acc-name"
                placeholder="Ej. Banpaís"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="acc-type">Tipo</Label>
              <Select value={type} onValueChange={(v) => setType(v as AccountType)}>
                <SelectTrigger id="acc-type">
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
            {type !== "EFECTIVO" && (
              <div className="space-y-1.5">
                <Label htmlFor="acc-inst">Banco / Institución</Label>
                <Input
                  id="acc-inst"
                  placeholder="Opcional"
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                />
              </div>
            )}
            <div className={cn("space-y-1.5", type === "EFECTIVO" && "sm:col-span-2")}>
              <Label htmlFor="acc-curr">Moneda principal</Label>
              <Select value={currency} onValueChange={(v) => setCurrency(v as Currency)}>
                <SelectTrigger id="acc-curr">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="HNL">Lempiras (HNL)</SelectItem>
                  <SelectItem value="USD">Dólares (USD)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Bank logo + Network + Card Style (hidden for cash accounts) */}
          {type !== "EFECTIVO" && (
            <>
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
            </>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="acc-init">Saldo inicial</Label>
              <Input
                id="acc-init"
                inputMode="decimal"
                value={initialStr}
                onChange={(e) => setInitialStr(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="acc-date">Fecha saldo inicial</Label>
              <Input
                id="acc-date"
                type="date"
                value={initialDate}
                onChange={(e) => setInitialDate(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="acc-aliases">Alias de voz (separados por coma)</Label>
            <Input
              id="acc-aliases"
              placeholder="bp, banpais, la de banpaís"
              value={aliasesStr}
              onChange={(e) => setAliasesStr(e.target.value)}
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border p-3">
            <Label htmlFor="acc-liq" className="text-sm cursor-pointer">
              Incluir en cálculo de liquidez
            </Label>
            <Switch
              id="acc-liq"
              checked={includeInLiquidity}
              onCheckedChange={setIncludeInLiquidity}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Guardando..." : "Guardar cuenta"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
