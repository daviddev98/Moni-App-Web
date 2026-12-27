"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Mic,
  Pencil,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import {
  archiveAccountAction,
  updateAccountAction,
} from "@/app/actions/moni-actions";
import { AccountCardSvg } from "@/components/accounts/account-card-svg";
import { AccountFormDialog } from "@/components/accounts/account-form-dialog";
import type { AccountWithBalance } from "@/components/accounts/accounts-view";
import { DepthCardCarousel } from "@/components/shared/depth-card-carousel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  ACCOUNT_TYPE_LABELS,
  CARD_STYLE_LABELS,
  type Account,
} from "@/domain/finance/account";
import { TRANSACTION_TYPE_LABELS, type Transaction } from "@/domain/finance/transaction";
import { cn, fmtDate, fmtMoney } from "@/lib/utils";

interface AccountDetailViewProps {
  readonly account: Account;
  readonly balanceCents: number;
  readonly transactions: readonly Transaction[];
  readonly today: string;
  readonly exchangeRateScaled: number;
  readonly carouselAccounts: readonly AccountWithBalance[];
  readonly currentIndex: number;
}

export function AccountDetailView({
  account,
  balanceCents,
  transactions,
  today,
  exchangeRateScaled,
  carouselAccounts,
  currentIndex,
}: AccountDetailViewProps) {
  const router = useRouter();
  const [editOpen, setEditOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");

  const filteredTxs = React.useMemo(() => {
    if (!search.trim()) return transactions;
    const q = search.toLowerCase();
    return transactions.filter(
      (tx) =>
        tx.description.toLowerCase().includes(q) ||
        TRANSACTION_TYPE_LABELS[tx.type].toLowerCase().includes(q)
    );
  }, [transactions, search]);

  const { totalIn, totalOut } = React.useMemo(() => {
    let incoming = 0;
    let outgoing = 0;
    for (const tx of transactions) {
      if (tx.status === "ANULADO") continue;
      if (tx.destinationAccountId === account.id) {
        incoming += tx.destinationAmountCents ?? tx.amountCents;
      }
      if (tx.sourceAccountId === account.id) {
        outgoing += tx.sourceDebitedCents ?? tx.amountCents;
      }
    }
    return { totalIn: incoming, totalOut: outgoing };
  }, [transactions, account.id]);

  async function toggleLiquidity(next: boolean) {
    const res = await updateAccountAction({ id: account.id, includeInLiquidity: next });
    if (!res.ok) {
      toast.error(res.errors[0]?.message ?? "No se pudo actualizar");
      return;
    }
    toast.success(
      next ? `"${account.name}" incluida en liquidez` : `"${account.name}" excluida de liquidez`
    );
  }

  async function handleArchive() {
    const res = await archiveAccountAction(account.id);
    if (!res.ok) {
      toast.error(res.errors[0]?.message ?? "No se pudo archivar");
      return;
    }
    toast.success(`Cuenta "${account.name}" archivada`);
    router.push("/cuentas");
  }

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <Button asChild variant="outline" size="icon" className="h-9 w-9 shrink-0 rounded-xl">
            <Link href="/cuentas" aria-label="Volver a Cuentas">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight truncate">{account.name}</h1>
              {account.archived && <Badge variant="destructive">Archivada</Badge>}
            </div>
            <p className="text-xs text-muted-foreground">
              {ACCOUNT_TYPE_LABELS[account.type]}
              {account.institution ? ` · ${account.institution}` : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setEditOpen(true)} className="gap-1.5">
            <Pencil className="h-4 w-4" />
            Editar cuenta
          </Button>
          {!account.archived && (
            <Button
              variant="ghost"
              onClick={() => void handleArchive()}
              className="gap-1.5 text-muted-foreground hover:text-destructive"
            >
              <Archive className="h-4 w-4" />
              Archivar
            </Button>
          )}
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Depth Carousel SVG Cards + Account Configuration */}
        <div className="space-y-4 lg:col-span-5 xl:col-span-4">
          <DepthCardCarousel
            currentIndex={currentIndex}
            items={carouselAccounts.map((item) => ({
              id: item.account.id,
              href: `/cuentas/${item.account.id}`,
              label: item.account.name,
              render: () => (
                <AccountCardSvg
                  account={item.account}
                  balanceCents={item.balanceCents}
                  exchangeRateScaled={exchangeRateScaled}
                />
              ),
            }))}
          />

          <div className="grid grid-cols-2 gap-3">
            <Card>
              <CardContent className="p-3.5">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Entradas</span>
                  <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-500" />
                </div>
                <p className="mt-1 text-base font-bold tabular-nums text-right text-emerald-600 dark:text-emerald-400">
                  {fmtMoney(totalIn, account.currency)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3.5">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Salidas</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-destructive" />
                </div>
                <p className="mt-1 text-base font-bold tabular-nums text-right text-destructive">
                  {fmtMoney(totalOut, account.currency)}
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Detalles de la cuenta</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Incluir en liquidez</span>
                <Switch
                  checked={account.includeInLiquidity}
                  disabled={account.archived}
                  onCheckedChange={(checked) => void toggleLiquidity(checked)}
                  aria-label={`Incluir ${account.name} en liquidez`}
                />
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Saldo inicial</span>
                <span className="font-semibold tabular-nums">
                  {fmtMoney(account.initialBalanceCents, account.currency)}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Fecha saldo inicial</span>
                <span className="font-medium">{fmtDate(account.initialBalanceDate)}</span>
              </div>

              {account.type !== "EFECTIVO" && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Diseño</span>
                  <span className="font-medium">
                    {CARD_STYLE_LABELS[account.cardStyle ?? "GLASS_DARK"]}
                  </span>
                </div>
              )}

              {account.aliases.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-border">
                  <span className="text-xs text-muted-foreground block">Alias de voz</span>
                  <div className="flex flex-wrap gap-1">
                    {account.aliases.map((al) => (
                      <Badge key={al} variant="outline" className="text-[10px] font-normal">
                        “{al}”
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Movements List */}
        <div className="lg:col-span-7 xl:col-span-8">
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-4">
              <CardTitle className="text-base">
                Movimientos ({filteredTxs.length})
              </CardTitle>
              <div className="relative w-full sm:w-64">
                <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
                <Input
                  placeholder="Buscar movimiento..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-9 pl-9"
                />
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {filteredTxs.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-10">
                  Sin movimientos registrados.
                </p>
              ) : (
                filteredTxs.map((tx) => {
                  const isIncoming = tx.destinationAccountId === account.id;
                  const displayCents = isIncoming
                    ? (tx.destinationAmountCents ?? tx.amountCents)
                    : (tx.sourceDebitedCents ?? tx.amountCents);
                  const displayCurrency = isIncoming
                    ? (tx.destinationCurrency ?? tx.currency)
                    : (tx.sourceCurrency ?? tx.currency);

                  return (
                    <div
                      key={tx.id}
                      className={cn(
                        "rounded-xl border border-border p-3.5 flex items-center justify-between gap-3",
                        tx.status === "ANULADO" && "opacity-50 line-through"
                      )}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium text-sm truncate">{tx.description}</p>
                          {tx.origin === "VOZ" && (
                            <Badge variant="info" className="text-[10px] gap-1">
                              <Mic className="h-2.5 w-2.5" />
                              Voz
                            </Badge>
                          )}
                          {tx.status === "ANULADO" && (
                            <Badge variant="destructive" className="text-[10px]">
                              Anulado
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {fmtDate(tx.date)} · {TRANSACTION_TYPE_LABELS[tx.type]}
                        </p>
                      </div>

                      <span
                        className={cn(
                          "font-bold text-sm tabular-nums shrink-0",
                          tx.status === "ANULADO"
                            ? "text-muted-foreground"
                            : isIncoming
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-destructive"
                        )}
                      >
                        {isIncoming ? "+" : "-"}
                        {fmtMoney(displayCents, displayCurrency)}
                      </span>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <AccountFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        editing={account}
        today={today}
        exchangeRateScaled={exchangeRateScaled}
        previewBalanceCents={balanceCents}
      />
    </div>
  );
}
