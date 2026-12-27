import { notFound } from "next/navigation";
import { obtenerTasaVigente } from "@/application/use-cases/settings-use-cases";
import { CardDetailView } from "@/components/cards/card-detail-view";
import type { CardOverviewItem } from "@/components/cards/cards-view";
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
  const orderedCards = allActiveCards.some((c) => c.id === card.id)
    ? allActiveCards
    : [card, ...allActiveCards];

  const allBalances = calculateAllCardBalances(orderedCards, transactions, today);
  const carouselCards: CardOverviewItem[] = orderedCards.map((c) => {
    const b = allBalances.get(c.id) ?? {
      cardId: c.id,
      debtHnlCents: c.initialDebtHnlCents,
      debtUsdCents: c.initialDebtUsdCents,
    };
    const usdHnl = convertUsdToHnlCents(b.debtUsdCents, exchangeRateScaled);
    return {
      card: c,
      debtHnlCents: b.debtHnlCents,
      debtUsdCents: b.debtUsdCents,
      consolidatedDebtHnlCents: b.debtHnlCents + (usdHnl.ok ? usdHnl.value : 0),
      evaluation: evaluateCardReminder(c, b, transactions, today, settings.globalReminders),
    };
  });

  const currentIndex = carouselCards.findIndex((item) => item.card.id === card.id);
  const currentItem = carouselCards[currentIndex]!;

  const cardTransactions = transactions
    .filter((tx) => tx.sourceCardId === card.id || tx.destinationCardId === card.id)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  return (
    <CardDetailView
      card={card}
      debtHnlCents={currentItem.debtHnlCents}
      debtUsdCents={currentItem.debtUsdCents}
      consolidatedDebtHnlCents={currentItem.consolidatedDebtHnlCents}
      evaluation={currentItem.evaluation}
      accounts={accounts}
      allActiveCards={allActiveCards}
      transactions={cardTransactions}
      financings={financings}
      globalReminders={settings.globalReminders}
      today={today}
      exchangeRateScaled={exchangeRateScaled}
      carouselCards={carouselCards}
      currentIndex={currentIndex}
    />
  );
}
