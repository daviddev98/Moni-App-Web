import { notFound } from "next/navigation";
import { obtenerTasaVigente } from "@/application/use-cases/settings-use-cases";
import { AccountDetailView } from "@/components/accounts/account-detail-view";
import { calculateAccountBalance } from "@/domain/finance/balance-calculator";
import { getMoniDeps } from "@/infrastructure/db/prisma-repositories";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function AccountDetailPage({ params }: PageProps) {
  const { id } = await params;
  const deps = getMoniDeps();
  const today = deps.clock.today();

  const [account, allAccounts, transactions, rateRes] = await Promise.all([
    deps.accounts.findById(id),
    deps.accounts.list({ includeArchived: false }),
    deps.transactions.list(),
    obtenerTasaVigente(deps, today),
  ]);

  if (!account) {
    notFound();
  }

  const orderedAccounts = allAccounts.some((a) => a.id === account.id)
    ? allAccounts
    : [account, ...allAccounts];
  const navItems = orderedAccounts.map((a) => ({
    id: a.id,
    href: `/cuentas/${a.id}`,
    label: a.name,
  }));
  const currentIndex = navItems.findIndex((item) => item.id === account.id);

  const balance = calculateAccountBalance(account, transactions, today);
  const accountTransactions = transactions
    .filter((tx) => tx.sourceAccountId === account.id || tx.destinationAccountId === account.id)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  return (
    <AccountDetailView
      account={account}
      balanceCents={balance.balanceCents}
      transactions={accountTransactions}
      today={today}
      exchangeRateScaled={rateRes.ok ? rateRes.value.rateScaled : 254800}
      navItems={navItems}
      currentIndex={currentIndex}
    />
  );
}
