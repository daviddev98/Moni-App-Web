import { obtenerDashboard } from "@/application/use-cases/dashboard-use-cases";
import { DashboardChartsView } from "@/components/dashboard/dashboard-charts-view";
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

export default async function GraficosPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const deps = getMoniDeps();

  const mode = firstString(sp.mode) === "RANGE" ? "RANGE" : "MONTH";
  const yearStr = firstString(sp.year);
  const monthStr = firstString(sp.month);
  const from = firstString(sp.from);
  const to = firstString(sp.to);
  const shortcut = firstString(sp.shortcut) as PeriodShortcut | undefined;
  const targetDate = firstString(sp.targetDate);

  const [dashRes, cards] = await Promise.all([
    obtenerDashboard(deps, {
      mode,
      year: yearStr ? Number(yearStr) : undefined,
      month: monthStr ? Number(monthStr) : undefined,
      from,
      to,
      shortcut,
      targetDate,
    }),
    deps.cards.list({ includeArchived: false }),
  ]);

  if (!dashRes.ok) {
    return (
      <Alert variant="destructive">
        <AlertTitle>No se pudieron cargar los gráficos</AlertTitle>
        <AlertDescription>
          {dashRes.error.map((e) => e.message).join(" · ")}
        </AlertDescription>
      </Alert>
    );
  }

  const backParams = new URLSearchParams();
  if (mode === "RANGE") {
    backParams.set("mode", "RANGE");
    if (from) backParams.set("from", from);
    if (to) backParams.set("to", to);
  } else {
    if (yearStr) backParams.set("year", yearStr);
    if (monthStr) backParams.set("month", monthStr);
  }
  if (shortcut) backParams.set("shortcut", shortcut);
  if (targetDate) backParams.set("targetDate", targetDate);
  const qs = backParams.toString();
  const backHref = qs ? `/?${qs}` : "/";

  return <DashboardChartsView data={dashRes.value} cards={cards} backHref={backHref} />;
}
