import {
  verifyAuditChain,
  type AuditChainVerification,
} from "@/infrastructure/audit/audit-chain";
import type { AuditLogEntry, AuditLogFilter } from "../ports/audit-log";
import type { MoniAppDeps } from "../ports/repositories";

export async function verificarBitacora(deps: MoniAppDeps): Promise<AuditChainVerification> {
  const entries = await deps.audit.listAllOrdered();
  return verifyAuditChain(entries);
}

export async function listarBitacora(
  deps: MoniAppDeps,
  filter?: AuditLogFilter
): Promise<AuditLogEntry[]> {
  return deps.audit.list(filter);
}
