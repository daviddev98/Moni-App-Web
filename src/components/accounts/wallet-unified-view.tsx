"use client";

import * as React from "react";
import { Plus, Wallet } from "lucide-react";
import { AccountCardSvg } from "@/components/accounts/account-card-svg";
import type { AccountWithBalance } from "@/components/accounts/accounts-view";
import { ProductFormDialog } from "@/components/accounts/product-form-dialog";
import type { CardOverviewItem } from "@/components/cards/cards-view";
import { CreditCardSvg } from "@/components/cards/credit-card-svg";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { GlobalReminderConfig } from "@/domain/finance/card-reminders";

export type WalletFilterTab = "todas" | "cuentas" | "tarjetas";

interface WalletUnifiedViewProps {
  readonly accountItems: readonly AccountWithBalance[];
  readonly cardItems: readonly CardOverviewItem[];
  readonly globalReminders: GlobalReminderConfig;
  readonly today: string;
  readonly exchangeRateScaled: number;
  readonly initialTab?: WalletFilterTab;
}

export function WalletUnifiedView({
  accountItems,
  cardItems,
  globalReminders,
  today,
  exchangeRateScaled,
  initialTab = "todas",
}: WalletUnifiedViewProps) {
  const [tab, setTab] = React.useState<WalletFilterTab>(initialTab);
  const [showArchived, setShowArchived] = React.useState(false);
  const [productFormOpen, setProductFormOpen] = React.useState(false);

  React.useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const visibleAccounts = accountItems.filter((i) => (showArchived ? true : !i.account.archived));
  const visibleCards = cardItems.filter((i) => (showArchived ? true : !i.card.archived));

  const showAccounts = tab === "todas" || tab === "cuentas";
  const showCards = tab === "todas" || tab === "tarjetas";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Wallet className="h-6 w-6 text-primary" />
          Cuentas y tarjetas
        </h1>

        <Button onClick={() => setProductFormOpen(true)} className="gap-1.5 self-start sm:self-auto">
          <Plus className="h-4 w-4" />
          Nuevo producto
        </Button>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={tab} onValueChange={(v) => setTab(v as WalletFilterTab)}>
          <TabsList>
            <TabsTrigger value="todas">
              Todas ({visibleAccounts.length + visibleCards.length})
            </TabsTrigger>
            <TabsTrigger value="cuentas">Cuentas ({visibleAccounts.length})</TabsTrigger>
            <TabsTrigger value="tarjetas">Tarjetas ({visibleCards.length})</TabsTrigger>
          </TabsList>
        </Tabs>

        <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
          <Switch checked={showArchived} onCheckedChange={setShowArchived} />
          Ver archivadas
        </label>
      </div>

      {/* Unified SVG Cards Grid */}
      <div className="space-y-6">
        {showAccounts && visibleAccounts.length > 0 && (
          <section className="space-y-3">
            {tab === "todas" && (
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Cuentas ({visibleAccounts.length})
              </h2>
            )}
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {visibleAccounts.map((item) => (
                <AccountCardSvg
                  key={item.account.id}
                  account={item.account}
                  balanceCents={item.balanceCents}
                  exchangeRateScaled={exchangeRateScaled}
                  href={`/cuentas/${item.account.id}`}
                />
              ))}
            </div>
          </section>
        )}

        {showCards && visibleCards.length > 0 && (
          <section className="space-y-3">
            {tab === "todas" && (
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Tarjetas de crédito ({visibleCards.length})
              </h2>
            )}
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {visibleCards.map((item) => (
                <CreditCardSvg
                  key={item.card.id}
                  card={item.card}
                  debtHnlCents={item.debtHnlCents}
                  debtUsdCents={item.debtUsdCents}
                  consolidatedDebtHnlCents={item.consolidatedDebtHnlCents}
                  evaluation={item.evaluation}
                  href={`/tarjetas/${item.card.id}`}
                />
              ))}
            </div>
          </section>
        )}

        {(!showAccounts || visibleAccounts.length === 0) &&
          (!showCards || visibleCards.length === 0) && (
            <p className="text-sm text-muted-foreground text-center py-12">
              No hay elementos para mostrar.
            </p>
          )}
      </div>

      <ProductFormDialog
        open={productFormOpen}
        onOpenChange={setProductFormOpen}
        defaultKind={tab === "tarjetas" ? "TARJETA" : "CUENTA"}
        globalReminders={globalReminders}
        today={today}
        exchangeRateScaled={exchangeRateScaled}
      />
    </div>
  );
}
