import { obtenerTasaVigente } from "@/application/use-cases/settings-use-cases";
import { AccountsView } from "@/components/accounts/accounts-view";
import { calculateAllAccountBalances } from "@/domain/finance/balance-calculator";
import { getMoniDeps } from "@/infrastructure/db/prisma-repositories";

export const dynamic = "force-dynamic";

export default async function CuentasPage() {
  const deps = getMoniDeps();
  const today = deps.clock.today();

  const [accounts, transactions, rateRes] = await Promise.all([
    deps.accounts.list({ includeArchived: true }),
    deps.transactions.list(),
    obtenerTasaVigente(deps, today),
  ]);

  const balances = calculateAllAccountBalances(accounts, transactions, today);
  const items = accounts.map((account) => ({
    account,
    balanceCents: balances.get(account.id)?.balanceCents ?? account.initialBalanceCents,
  }));

  return (
    <AccountsView
      items={items}
      transactions={transactions}
      today={today}
      exchangeRateScaled={rateRes.ok ? rateRes.value.rateScaled : 254800}
    />
  );
}
