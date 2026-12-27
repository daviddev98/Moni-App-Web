"use client";

import * as React from "react";
import { Archive, Pencil, Plus, Wallet } from "lucide-react";
import { toast } from "sonner";
import {
  archiveAccountAction,
  createAccountAction,
  updateAccountAction,
} from "@/app/actions/moni-actions";
import { AccountCardSvg } from "@/components/accounts/account-card-svg";
import { BankLogoAndNetworkPicker } from "@/components/cards/bank-logo-picker";
import { Badge } from "@/components/ui/badge";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import {
  ACCOUNT_TYPE_LABELS,
  ACCOUNT_TYPES,
  type Account,
  type AccountType,
  type CardNetwork,
} from "@/domain/finance/account";
import { TRANSACTION_TYPE_LABELS, type Transaction } from "@/domain/finance/transaction";
import { decimalStringToCents, type Currency } from "@/domain/shared/money";
import { cn, fmtDate, fmtMoney, toDecimalString } from "@/lib/utils";

export interface AccountWithBalance {
  readonly account: Account;
  readonly balanceCents: number;
}

interface AccountsViewProps {
  readonly items: readonly AccountWithBalance[];
  readonly transactions: readonly Transaction[];
  readonly today: string;
  readonly exchangeRateScaled: number;
}

const CARD_COLOR_SWATCHES = [
  "#0ea5e9",
  "#2563eb",
  "#dc2626",
  "#e11d48",
  "#059669",
  "#d97706",
  "#7c3aed",
  "#334155",
] as const;

export function AccountsView({
  items,
  transactions,
  today,
  exchangeRateScaled,
}: AccountsViewProps) {
  const [showArchived, setShowArchived] = React.useState(false);
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Account | null>(null);
  const [detailAccountId, setDetailAccountId] = React.useState<string | null>(null);

  // Form fields
  const [name, setName] = React.useState("");
  const [type, setType] = React.useState<AccountType>("AHORRO");
  const [institution, setInstitution] = React.useState("");
  const [currency, setCurrency] = React.useState<Currency>("HNL");
  const [initialStr, setInitialStr] = React.useState("0.00");
  const [initialDate, setInitialDate] = React.useState(today);
  const [includeInLiquidity, setIncludeInLiquidity] = React.useState(true);
  const [color, setColor] = React.useState("#0ea5e9");
  const [cardNetwork, setCardNetwork] = React.useState<CardNetwork | null>(null);
  const [bankLogo, setBankLogo] = React.useState<string | null>(null);
  const [aliasesStr, setAliasesStr] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const visibleItems = items.filter((i) => (showArchived ? true : !i.account.archived));
  const detailItem = React.useMemo(
    () => (detailAccountId ? items.find((i) => i.account.id === detailAccountId) ?? null : null),
    [detailAccountId, items]
  );

  function openCreate() {
    setEditing(null);
    setName("");
    setType("AHORRO");
    setInstitution("");
    setCurrency("HNL");
    setInitialStr("0.00");
    setInitialDate(today);
    setIncludeInLiquidity(true);
    setColor("#0ea5e9");
    setCardNetwork("VISA");
    setBankLogo(null);
    setAliasesStr("");
    setFormOpen(true);
  }

  function openEdit(acc: Account) {
    setEditing(acc);
    setName(acc.name);
    setType(acc.type);
    setInstitution(acc.institution ?? "");
    setCurrency(acc.currency);
    setInitialStr(toDecimalString(acc.initialBalanceCents));
    setInitialDate(acc.initialBalanceDate);
    setIncludeInLiquidity(acc.includeInLiquidity);
    setColor(acc.color || "#0ea5e9");
    setCardNetwork(acc.cardNetwork ?? null);
    setBankLogo(acc.bankLogo ?? null);
    setAliasesStr(acc.aliases.join(", "));
    setFormOpen(true);
  }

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
      setFormOpen(false);
    } finally {
      setSaving(false);
    }
  }

  async function toggleLiquidity(acc: Account, next: boolean) {
    const res = await updateAccountAction({ id: acc.id, includeInLiquidity: next });
    if (!res.ok) {
      toast.error(res.errors[0]?.message ?? "No se pudo actualizar");
      return;
    }
    toast.success(
      next ? `"${acc.name}" incluida en liquidez` : `"${acc.name}" excluida de liquidez`
    );
  }

  async function handleArchive(acc: Account) {
    const res = await archiveAccountAction(acc.id);
    if (!res.ok) {
      toast.error(res.errors[0]?.message ?? "No se pudo archivar");
      return;
    }
    toast.success(`Cuenta "${acc.name}" archivada`);
    setDetailAccountId(null);
  }

  const detailTxs = React.useMemo(() => {
    if (!detailItem) return [];
    const id = detailItem.account.id;
    return transactions.filter(
      (tx) => tx.sourceAccountId === id || tx.destinationAccountId === id
    );
  }, [detailItem, transactions]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Wallet className="h-6 w-6 text-primary" />
            Cuentas
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
            <Switch checked={showArchived} onCheckedChange={setShowArchived} />
            Ver archivadas
          </label>
          <Button onClick={openCreate} className="gap-1.5">
            <Plus className="h-4 w-4" />
            Nueva cuenta
          </Button>
        </div>
      </div>

      {/* SVG Cards & Wallets Grid */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {visibleItems.map((item) => (
          <AccountCardSvg
            key={item.account.id}
            account={item.account}
            balanceCents={item.balanceCents}
            exchangeRateScaled={exchangeRateScaled}
            onClick={() => setDetailAccountId(item.account.id)}
          />
        ))}
      </div>

      {/* Create / Edit Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-lg max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar cuenta" : "Nueva cuenta"}</DialogTitle>
          </DialogHeader>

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
                    {ACCOUNT_TYPES.map((t) => (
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

            {/* Bank logo + VISA/MASTERCARD/AMEX picker (hidden for cash accounts) */}
            {type !== "EFECTIVO" && (
              <>
                <BankLogoAndNetworkPicker
                  cardNetwork={cardNetwork}
                  onCardNetworkChange={setCardNetwork}
                  bankLogo={bankLogo}
                  onBankLogoChange={setBankLogo}
                />

                <div className="space-y-1.5">
                  <Label className="text-xs">Color de tarjeta</Label>
                  <div className="flex flex-wrap items-center gap-2">
                    {CARD_COLOR_SWATCHES.map((swatch) => (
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
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Guardando..." : "Guardar cuenta"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Account Detail & Management Sheet */}
      <Sheet open={detailItem !== null} onOpenChange={(o) => !o && setDetailAccountId(null)}>
        <SheetContent className="sm:max-w-lg overflow-y-auto">
          {detailItem && (
            <>
              <SheetHeader>
                <SheetTitle>{detailItem.account.name}</SheetTitle>
                <SheetDescription>
                  {ACCOUNT_TYPE_LABELS[detailItem.account.type]}
                  {detailItem.account.institution ? ` · ${detailItem.account.institution}` : ""}
                </SheetDescription>
              </SheetHeader>

              <div className="mt-4 space-y-5">
                {/* Compact SVG Card/Wallet Preview */}
                <AccountCardSvg
                  account={detailItem.account}
                  balanceCents={detailItem.balanceCents}
                  exchangeRateScaled={exchangeRateScaled}
                  compact
                />

                {/* Account Management Controls */}
                <div className="space-y-3 rounded-xl border border-border bg-muted/30 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">Incluir en liquidez</span>
                    <Switch
                      checked={detailItem.account.includeInLiquidity}
                      disabled={detailItem.account.archived}
                      onCheckedChange={(checked) =>
                        void toggleLiquidity(detailItem.account, checked)
                      }
                      aria-label={`Incluir ${detailItem.account.name} en liquidez`}
                    />
                  </div>

                  {detailItem.account.aliases.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {detailItem.account.aliases.map((al) => (
                        <Badge key={al} variant="outline" className="text-[10px] font-normal">
                          “{al}”
                        </Badge>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 gap-1.5"
                      onClick={() => openEdit(detailItem.account)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Editar cuenta
                    </Button>
                    {!detailItem.account.archived && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="gap-1.5 text-muted-foreground hover:text-destructive"
                        onClick={() => void handleArchive(detailItem.account)}
                      >
                        <Archive className="h-3.5 w-3.5" />
                        Archivar
                      </Button>
                    )}
                  </div>
                </div>

                <Separator />

                {/* Account Movements */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold">Movimientos ({detailTxs.length})</h2>
                  </div>

                  {detailTxs.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-4 text-center">
                      Sin movimientos registrados.
                    </p>
                  ) : (
                    detailTxs.map((tx) => (
                      <div
                        key={tx.id}
                        className={cn(
                          "rounded-xl border border-border p-3 text-sm flex items-center justify-between gap-2",
                          tx.status === "ANULADO" && "opacity-50 line-through"
                        )}
                      >
                        <div className="min-w-0">
                          <p className="font-medium truncate">{tx.description}</p>
                          <p className="text-xs text-muted-foreground">
                            {fmtDate(tx.date)} · {TRANSACTION_TYPE_LABELS[tx.type]}
                          </p>
                        </div>
                        <span className="font-semibold tabular-nums shrink-0">
                          {fmtMoney(tx.amountCents, tx.currency)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
