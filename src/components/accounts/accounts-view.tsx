"use client";

import * as React from "react";
import { Archive, Eye, Pencil, Plus, Wallet } from "lucide-react";
import { toast } from "sonner";
import {
  archiveAccountAction,
  createAccountAction,
  updateAccountAction,
} from "@/app/actions/moni-actions";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
} from "@/domain/finance/account";
import { TRANSACTION_TYPE_LABELS, type Transaction } from "@/domain/finance/transaction";
import { convertUsdToHnlCents } from "@/domain/shared/exchange-rate";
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

export function AccountsView({
  items,
  transactions,
  today,
  exchangeRateScaled,
}: AccountsViewProps) {
  const [showArchived, setShowArchived] = React.useState(false);
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Account | null>(null);
  const [detailAccount, setDetailAccount] = React.useState<AccountWithBalance | null>(null);

  // Form fields
  const [name, setName] = React.useState("");
  const [type, setType] = React.useState<AccountType>("AHORRO");
  const [institution, setInstitution] = React.useState("");
  const [currency, setCurrency] = React.useState<Currency>("HNL");
  const [initialStr, setInitialStr] = React.useState("0.00");
  const [initialDate, setInitialDate] = React.useState(today);
  const [includeInLiquidity, setIncludeInLiquidity] = React.useState(true);
  const [aliasesStr, setAliasesStr] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const visibleItems = items.filter((i) => (showArchived ? true : !i.account.archived));

  function openCreate() {
    setEditing(null);
    setName("");
    setType("AHORRO");
    setInstitution("");
    setCurrency("HNL");
    setInitialStr("0.00");
    setInitialDate(today);
    setIncludeInLiquidity(true);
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

    setSaving(true);
    try {
      const res = editing
        ? await updateAccountAction({
            id: editing.id,
            name,
            type,
            institution: institution || null,
            currency,
            initialBalanceCents: centsRes.value,
            initialBalanceDate: initialDate,
            includeInLiquidity,
            aliases,
          })
        : await createAccountAction({
            name,
            type,
            institution: institution || null,
            currency,
            initialBalanceCents: centsRes.value,
            initialBalanceDate: initialDate,
            includeInLiquidity,
            aliases,
          });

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
      next
        ? `"${acc.name}" incluida en liquidez`
        : `"${acc.name}" excluida de liquidez`
    );
  }

  async function handleArchive(acc: Account) {
    const res = await archiveAccountAction(acc.id);
    if (!res.ok) {
      toast.error(res.errors[0]?.message ?? "No se pudo archivar");
      return;
    }
    toast.success(`Cuenta "${acc.name}" archivada`);
  }

  const detailTxs = React.useMemo(() => {
    if (!detailAccount) return [];
    const id = detailAccount.account.id;
    return transactions.filter(
      (tx) => tx.sourceAccountId === id || tx.destinationAccountId === id
    );
  }, [detailAccount, transactions]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Wallet className="h-6 w-6 text-primary" />
            Cuentas líquidas
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Ahorros, efectivo y puntos bancarios con alias para el registro por voz
          </p>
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

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {visibleItems.map((item) => {
          const { account, balanceCents } = item;
          const usdConv =
            account.currency === "USD"
              ? convertUsdToHnlCents(balanceCents, exchangeRateScaled)
              : null;

          return (
            <Card
              key={account.id}
              className={cn("flex flex-col justify-between", account.archived && "opacity-60")}
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-3 w-3 rounded-full shrink-0"
                        style={{ backgroundColor: account.color }}
                      />
                      <CardTitle className="truncate">{account.name}</CardTitle>
                    </div>
                    <CardDescription className="mt-1">
                      {ACCOUNT_TYPE_LABELS[account.type]}
                      {account.institution ? ` · ${account.institution}` : ""}
                    </CardDescription>
                  </div>
                  <Badge variant={account.currency === "USD" ? "info" : "secondary"}>
                    {account.currency}
                  </Badge>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                <div>
                  <p className="text-2xl font-bold tabular-nums">
                    {fmtMoney(balanceCents, account.currency)}
                  </p>
                  {usdConv?.ok && (
                    <p className="text-xs text-muted-foreground tabular-nums mt-0.5">
                      Equivalente: {fmtMoney(usdConv.value, "HNL")}
                    </p>
                  )}
                </div>

                {account.aliases.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {account.aliases.map((al) => (
                      <Badge key={al} variant="outline" className="text-[10px] font-normal">
                        “{al}”
                      </Badge>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-2">
                  <span className="text-xs text-muted-foreground">Incluir en liquidez</span>
                  <Switch
                    checked={account.includeInLiquidity}
                    disabled={account.archived}
                    onCheckedChange={(checked) => void toggleLiquidity(account, checked)}
                    aria-label={`Incluir ${account.name} en liquidez`}
                  />
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1 gap-1"
                    onClick={() => setDetailAccount(item)}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Movimientos
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => openEdit(account)}
                    aria-label={`Editar ${account.name}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  {!account.archived && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() => void handleArchive(account)}
                      aria-label={`Archivar ${account.name}`}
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

      {/* Create / Edit Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar cuenta" : "Nueva cuenta líquida"}</DialogTitle>
            <DialogDescription>
              Define el saldo inicial, la moneda y los alias que Moni reconocerá por voz.
            </DialogDescription>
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
              <div className="space-y-1.5">
                <Label htmlFor="acc-inst">Banco / Institución</Label>
                <Input
                  id="acc-inst"
                  placeholder="Opcional"
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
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

      {/* Account Detail Sheet */}
      <Sheet open={detailAccount !== null} onOpenChange={(o) => !o && setDetailAccount(null)}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>{detailAccount?.account.name}</SheetTitle>
            <SheetDescription>
              Saldo actual:{" "}
              <strong className="text-foreground tabular-nums">
                {detailAccount
                  ? fmtMoney(detailAccount.balanceCents, detailAccount.account.currency)
                  : ""}
              </strong>
            </SheetDescription>
          </SheetHeader>

          <div className="space-y-2.5 mt-4">
            {detailTxs.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sin movimientos registrados.</p>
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
        </SheetContent>
      </Sheet>
    </div>
  );
}
