import { obtenerTasaVigente } from "@/application/use-cases/settings-use-cases";
import { CardsView, type CardOverviewItem } from "@/components/cards/cards-view";
import { calculateAllCardBalances } from "@/domain/finance/balance-calculator";
import { evaluateCardReminder } from "@/domain/finance/card-reminders";
import { convertUsdToHnlCents } from "@/domain/shared/exchange-rate";
import { getMoniDeps } from "@/infrastructure/db/prisma-repositories";

export const dynamic = "force-dynamic";

export default async function TarjetasPage() {
  const deps = getMoniDeps();
  const today = deps.clock.today();

  const [cards, accounts, transactions, rateRes, settings] = await Promise.all([
    deps.cards.list({ includeArchived: true }),
    deps.accounts.list({ includeArchived: false }),
    deps.transactions.list(),
    obtenerTasaVigente(deps, today),
    deps.settings.getSettings(),
  ]);

  const exchangeRateScaled = rateRes.ok ? rateRes.value.rateScaled : 254800;
  const balances = calculateAllCardBalances(cards, transactions, today);

  const items: CardOverviewItem[] = cards.map((card) => {
    const bal = balances.get(card.id) ?? {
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

    return {
      card,
      debtHnlCents: bal.debtHnlCents,
      debtUsdCents: bal.debtUsdCents,
      consolidatedDebtHnlCents,
      evaluation,
    };
  });

  return (
    <CardsView
      items={items}
      accounts={accounts}
      transactions={transactions}
      globalReminders={settings.globalReminders}
      today={today}
      exchangeRateScaled={exchangeRateScaled}
    />
  );
}
