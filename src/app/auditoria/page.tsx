import { listarBitacora, verificarBitacora } from "@/application/use-cases/audit-use-cases";
import { AuditView } from "@/components/audit/audit-view";
import { getMoniDeps } from "@/infrastructure/db/prisma-repositories";

export const dynamic = "force-dynamic";

export default async function AuditoriaPage() {
  const deps = getMoniDeps();
  const [entries, verification] = await Promise.all([
    listarBitacora(deps, { limit: 200 }),
    verificarBitacora(deps),
  ]);

  return <AuditView entries={entries} initialVerification={verification} />;
}
