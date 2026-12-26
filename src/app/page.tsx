import { obtenerDashboard } from "@/application/use-cases/dashboard-use-cases";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { PeriodShortcut } from "@/domain/finance/period";
import { getMoniDeps } from "@/infrastructure/db/prisma-repositories";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function firstString(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export default async function DashboardPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const deps = getMoniDeps();

  const mode = firstString(sp.mode) === "RANGE" ? "RANGE" : "MONTH";
  const yearStr = firstString(sp.year);
  const monthStr = firstString(sp.month);
  const from = firstString(sp.from);
  const to = firstString(sp.to);
  const shortcut = firstString(sp.shortcut) as PeriodShortcut | undefined;
  const targetDate = firstString(sp.targetDate);

  const [dashRes, accounts, cards] = await Promise.all([
    obtenerDashboard(deps, {
      mode,
      year: yearStr ? Number(yearStr) : undefined,
      month: monthStr ? Number(monthStr) : undefined,
      from,
      to,
      shortcut,
      targetDate,
    }),
    deps.accounts.list({ includeArchived: false }),
    deps.cards.list({ includeArchived: false }),
  ]);

  if (!dashRes.ok) {
    return (
      <Alert variant="destructive">
        <AlertTitle>No se pudo cargar el dashboard</AlertTitle>
        <AlertDescription>
          {dashRes.error.map((e) => e.message).join(" · ")}
        </AlertDescription>
      </Alert>
    );
  }

  return <DashboardView data={dashRes.value} accounts={accounts} cards={cards} />;
}
