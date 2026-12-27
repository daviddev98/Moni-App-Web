import { notFound } from "next/navigation";
import { obtenerTasaVigente } from "@/application/use-cases/settings-use-cases";
import { CardDetailView } from "@/components/cards/card-detail-view";
import { calculateAllCardBalances } from "@/domain/finance/balance-calculator";
import { evaluateCardReminder } from "@/domain/finance/card-reminders";
import { convertUsdToHnlCents } from "@/domain/shared/exchange-rate";
import { getMoniDeps } from "@/infrastructure/db/prisma-repositories";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function CardDetailPage({ params }: PageProps) {
  const { id } = await params;
  const deps = getMoniDeps();
  const today = deps.clock.today();

  const [card, allActiveCards, accounts, transactions, financings, rateRes, settings] =
    await Promise.all([
      deps.cards.findById(id),
      deps.cards.list({ includeArchived: false }),
      deps.accounts.list({ includeArchived: false }),
      deps.transactions.list(),
      deps.cardFinancings.listByCard(id),
      obtenerTasaVigente(deps, today),
      deps.settings.getSettings(),
    ]);

  if (!card) {
    notFound();
  }

  const exchangeRateScaled = rateRes.ok ? rateRes.value.rateScaled : 254800;
  const bal = calculateAllCardBalances([card], transactions, today).get(card.id) ?? {
    cardId: card.id,
    debtHnlCents: card.initialDebtHnlCents,
    debtUsdCents: card.initialDebtUsdCents,
  };
  const usdHnl = convertUsdToHnlCents(bal.debtUsdCents, exchangeRateScaled);
  const consolidatedDebtHnlCents = bal.debtHnlCents + (usdHnl.ok ? usdHnl.value : 0);
  const evaluation = evaluateCardReminder(
    card,
    bal,
    transactions,
    today,
    settings.globalReminders
  );

  const orderedCards = allActiveCards.some((c) => c.id === card.id)
    ? allActiveCards
    : [card, ...allActiveCards];
  const navItems = orderedCards.map((c) => ({
    id: c.id,
    href: `/tarjetas/${c.id}`,
    label: c.name,
  }));
  const currentIndex = navItems.findIndex((item) => item.id === card.id);

  const cardTransactions = transactions
    .filter((tx) => tx.sourceCardId === card.id || tx.destinationCardId === card.id)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  return (
    <CardDetailView
      card={card}
      debtHnlCents={bal.debtHnlCents}
      debtUsdCents={bal.debtUsdCents}
      consolidatedDebtHnlCents={consolidatedDebtHnlCents}
      evaluation={evaluation}
      accounts={accounts}
      allActiveCards={allActiveCards}
      transactions={cardTransactions}
      financings={financings}
      globalReminders={settings.globalReminders}
      today={today}
      exchangeRateScaled={exchangeRateScaled}
      navItems={navItems}
      currentIndex={currentIndex}
    />
  );
}
