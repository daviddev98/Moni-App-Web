import { obtenerHojaDePosicion } from "@/application/use-cases/dashboard-use-cases";
import { PositionSheetView } from "@/components/position/position-sheet-view";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { getMoniDeps } from "@/infrastructure/db/prisma-repositories";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function PosicionPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const deps = getMoniDeps();
  const settings = await deps.settings.getSettings();

  const targetDate = Array.isArray(sp.targetDate) ? sp.targetDate[0] : sp.targetDate;
  const includePointsParam = Array.isArray(sp.includePoints)
    ? sp.includePoints[0]
    : sp.includePoints;
  const includePoints =
    includePointsParam !== undefined
      ? includePointsParam === "true"
      : settings.includePointsInLiquidity;

  const res = await obtenerHojaDePosicion(deps, {
    targetDate,
    includePoints,
  });

  if (!res.ok) {
    return (
      <Alert variant="destructive">
        <AlertTitle>No se pudo generar la hoja de posición</AlertTitle>
        <AlertDescription>{res.error.map((e) => e.message).join(" · ")}</AlertDescription>
      </Alert>
    );
  }

  return <PositionSheetView sheet={res.value} includePoints={includePoints} />;
}
