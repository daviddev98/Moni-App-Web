import { TransactionsView } from "@/components/transactions/transactions-view";
import { getMoniDeps } from "@/infrastructure/db/prisma-repositories";

export const dynamic = "force-dynamic";

export default async function MovimientosPage() {
  const deps = getMoniDeps();
  const today = deps.clock.today();

  const [transactions, accounts, cards, categories] = await Promise.all([
    deps.transactions.list(),
    deps.accounts.list({ includeArchived: true }),
    deps.cards.list({ includeArchived: true }),
    deps.categories.list(),
  ]);

  return (
    <TransactionsView
      transactions={transactions}
      accounts={accounts}
      cards={cards}
      categories={categories}
      today={today}
    />
  );
}
