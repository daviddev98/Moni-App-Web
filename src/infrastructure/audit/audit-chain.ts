import crypto from "node:crypto";
import type {
  AuditEventType,
  AuditLogEntry,
  AuditLogRepository,
} from "@/application/ports/audit-log";
import type { Clock } from "@/application/ports/clock";
import type { IdGenerator } from "@/application/ports/id-generator";

export const GENESIS_HASH = "GENESIS";

export function canonicalizeJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalizeJson(item)).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  const pairs = keys
    .filter((k) => obj[k] !== undefined)
    .map((k) => `${JSON.stringify(k)}:${canonicalizeJson(obj[k])}`);
  return `{${pairs.join(",")}}`;
}

export function computeAuditHash(params: {
  readonly previousHash: string;
  readonly sequence: number;
  readonly type: AuditEventType;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly createdAt: string;
}): string {
  const input = `${params.previousHash}|${params.sequence}|${params.type}|${canonicalizeJson(
    params.payload
  )}|${params.createdAt}`;
  return crypto.createHash("sha256").update(input, "utf8").digest("hex");
}

export async function appendAuditEvent(
  repo: AuditLogRepository,
  clock: Clock,
  ids: IdGenerator,
  event: {
    readonly type: AuditEventType;
    readonly entityType: string;
    readonly entityId: string;
    readonly payload: Readonly<Record<string, unknown>>;
  }
): Promise<AuditLogEntry> {
  const latest = await repo.getLatest();
  const sequence = latest ? latest.sequence + 1 : 1;
  const previousHash = latest ? latest.hash : GENESIS_HASH;
  const createdAt = clock.nowIso();

  const hash = computeAuditHash({
    previousHash,
    sequence,
    type: event.type,
    payload: event.payload,
    createdAt,
  });

  const entry: AuditLogEntry = {
    id: ids.nextId("aud"),
    sequence,
    type: event.type,
    entityType: event.entityType,
    entityId: event.entityId,
    payload: event.payload,
    previousHash,
    hash,
    createdAt,
  };

  return repo.append(entry);
}

export interface AuditChainVerification {
  readonly valid: boolean;
  readonly checkedCount: number;
  readonly brokenAtSequence: number | null;
  readonly reason: string | null;
}

export function verifyAuditChain(entries: readonly AuditLogEntry[]): AuditChainVerification {
  const sorted = [...entries].sort((a, b) => a.sequence - b.sequence);
  let expectedPreviousHash = GENESIS_HASH;
  let expectedSequence = 1;

  for (const entry of sorted) {
    if (entry.sequence !== expectedSequence) {
      return {
        valid: false,
        checkedCount: sorted.length,
        brokenAtSequence: expectedSequence,
        reason: `Falta la secuencia #${expectedSequence} (se encontró #${entry.sequence}); posible entrada eliminada.`,
      };
    }

    if (entry.previousHash !== expectedPreviousHash) {
      return {
        valid: false,
        checkedCount: sorted.length,
        brokenAtSequence: entry.sequence,
        reason: `El hash anterior en secuencia #${entry.sequence} no coincide con la entrada previa.`,
      };
    }

    const recomputed = computeAuditHash({
      previousHash: entry.previousHash,
      sequence: entry.sequence,
      type: entry.type,
      payload: entry.payload,
      createdAt: entry.createdAt,
    });

    if (recomputed !== entry.hash) {
      return {
        valid: false,
        checkedCount: sorted.length,
        brokenAtSequence: entry.sequence,
        reason: `El hash de la secuencia #${entry.sequence} fue alterado y no coincide con su contenido.`,
      };
    }

    expectedPreviousHash = entry.hash;
    expectedSequence += 1;
  }

  return {
    valid: true,
    checkedCount: sorted.length,
    brokenAtSequence: null,
    reason: null,
  };
}
