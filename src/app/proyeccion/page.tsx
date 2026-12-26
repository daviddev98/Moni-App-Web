import { obtenerProyeccionAFecha } from "@/application/use-cases/dashboard-use-cases";
import { ProjectionView } from "@/components/planned/projection-view";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { addDays } from "@/domain/shared/dates";
import { getMoniDeps } from "@/infrastructure/db/prisma-repositories";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function ProyeccionPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const deps = getMoniDeps();
  const today = deps.clock.today();

  const rawTarget = Array.isArray(sp.targetDate) ? sp.targetDate[0] : sp.targetDate;
  const targetDate = rawTarget && rawTarget >= today ? rawTarget : addDays(today, 30);

  const [projRes, plannedMovements, accounts, cards, categories] = await Promise.all([
    obtenerProyeccionAFecha(deps, targetDate),
    deps.planned.list(),
    deps.accounts.list({ includeArchived: false }),
    deps.cards.list({ includeArchived: false }),
    deps.categories.list(),
  ]);

  if (!projRes.ok) {
    return (
      <Alert variant="destructive">
        <AlertTitle>No se pudo calcular la proyección</AlertTitle>
        <AlertDescription>{projRes.error.map((e) => e.message).join(" · ")}</AlertDescription>
      </Alert>
    );
  }

  return (
    <ProjectionView
      projection={projRes.value}
      plannedMovements={plannedMovements}
      accounts={accounts}
      cards={cards}
      categories={categories}
      today={today}
    />
  );
}
