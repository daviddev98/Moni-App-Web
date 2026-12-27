"use client";

import * as React from "react";
import { Plus, Wallet } from "lucide-react";
import { AccountCardSvg } from "@/components/accounts/account-card-svg";
import { AccountFormDialog } from "@/components/accounts/account-form-dialog";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { Account } from "@/domain/finance/account";
import type { Transaction } from "@/domain/finance/transaction";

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
  today,
  exchangeRateScaled,
}: AccountsViewProps) {
  const [showArchived, setShowArchived] = React.useState(false);
  const [formOpen, setFormOpen] = React.useState(false);

  const visibleItems = items.filter((i) => (showArchived ? true : !i.account.archived));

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
          <Button onClick={() => setFormOpen(true)} className="gap-1.5">
            <Plus className="h-4 w-4" />
            Nueva cuenta
          </Button>
        </div>
      </div>

      {/* SVG Cards & Wallets Grid — clicking routes to /cuentas/[id] */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {visibleItems.map((item) => (
          <AccountCardSvg
            key={item.account.id}
            account={item.account}
            balanceCents={item.balanceCents}
            exchangeRateScaled={exchangeRateScaled}
            href={`/cuentas/${item.account.id}`}
          />
        ))}
      </div>

      <AccountFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editing={null}
        today={today}
        exchangeRateScaled={exchangeRateScaled}
      />
    </div>
  );
}
