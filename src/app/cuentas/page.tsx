import { obtenerTasaVigente } from "@/application/use-cases/settings-use-cases";
import {
  WalletUnifiedView,
  type WalletFilterTab,
} from "@/components/accounts/wallet-unified-view";
import type { CardOverviewItem } from "@/components/cards/cards-view";
import {
  calculateAllAccountBalances,
  calculateAllCardBalances,
} from "@/domain/finance/balance-calculator";
import { evaluateCardReminder } from "@/domain/finance/card-reminders";
import { convertUsdToHnlCents } from "@/domain/shared/exchange-rate";
import { getMoniDeps } from "@/infrastructure/db/prisma-repositories";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function CuentasPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const rawTab = Array.isArray(sp.tab) ? sp.tab[0] : sp.tab;
  const initialTab: WalletFilterTab =
    rawTab === "cuentas" || rawTab === "tarjetas" ? rawTab : "todas";

  const deps = getMoniDeps();
  const today = deps.clock.today();

  const [accounts, cards, transactions, rateRes, settings] = await Promise.all([
    deps.accounts.list({ includeArchived: true }),
    deps.cards.list({ includeArchived: true }),
    deps.transactions.list(),
    obtenerTasaVigente(deps, today),
    deps.settings.getSettings(),
  ]);

  const exchangeRateScaled = rateRes.ok ? rateRes.value.rateScaled : 254800;
  const accountBalances = calculateAllAccountBalances(accounts, transactions, today);
  const cardBalances = calculateAllCardBalances(cards, transactions, today);

  const accountItems = accounts.map((account) => ({
    account,
    balanceCents: accountBalances.get(account.id)?.balanceCents ?? account.initialBalanceCents,
  }));

  const cardItems: CardOverviewItem[] = cards.map((card) => {
    const bal = cardBalances.get(card.id) ?? {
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
    <WalletUnifiedView
      accountItems={accountItems}
      cardItems={cardItems}
      globalReminders={settings.globalReminders}
      today={today}
      exchangeRateScaled={exchangeRateScaled}
      initialTab={initialTab}
    />
  );
}
