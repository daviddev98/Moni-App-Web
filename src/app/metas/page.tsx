import { obtenerTasaVigente } from "@/application/use-cases/settings-use-cases";
import { SavingsGoalsView } from "@/components/goals/savings-goals-view";
import { getMoniDeps } from "@/infrastructure/db/prisma-repositories";

export const dynamic = "force-dynamic";

export default async function MetasPage() {
  const deps = getMoniDeps();
  const today = deps.clock.today();

  const [goals, accounts, rateRes] = await Promise.all([
    deps.savingsGoals.list(),
    deps.accounts.list({ includeArchived: false }),
    obtenerTasaVigente(deps, today),
  ]);

  return (
    <SavingsGoalsView
      goals={goals}
      accounts={accounts}
      today={today}
      exchangeRateScaled={rateRes.ok ? rateRes.value.rateScaled : 254800}
    />
  );
}
