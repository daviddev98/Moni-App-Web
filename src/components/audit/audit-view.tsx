"use client";

import * as React from "react";
import { CheckCircle2, ShieldAlert, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { verifyAuditAction } from "@/app/actions/moni-actions";
import type { AuditLogEntry } from "@/application/ports/audit-log";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AuditChainVerification } from "@/infrastructure/audit/audit-chain";

interface AuditViewProps {
  readonly entries: readonly AuditLogEntry[];
  readonly initialVerification: AuditChainVerification;
}

export function AuditView({ entries, initialVerification }: AuditViewProps) {
  const [verification, setVerification] =
    React.useState<AuditChainVerification>(initialVerification);
  const [verifying, setVerifying] = React.useState(false);
  const [typeFilter, setTypeFilter] = React.useState("ALL");
  const [dateFilter, setDateFilter] = React.useState("");

  const eventTypes = React.useMemo(
    () => Array.from(new Set(entries.map((e) => e.type))).sort(),
    [entries]
  );

  const filtered = React.useMemo(() => {
    return entries.filter((e) => {
      if (typeFilter !== "ALL" && e.type !== typeFilter) return false;
      if (dateFilter && e.createdAt.slice(0, 10) !== dateFilter) return false;
      return true;
    });
  }, [entries, typeFilter, dateFilter]);

  async function handleVerify() {
    setVerifying(true);
    try {
      const res = await verifyAuditAction();
      if (res.ok) {
        setVerification(res.data);
        if (res.data.valid) {
          toast.success(
            `Integridad verificada: ${res.data.checkedCount} entradas con cadena SHA-256 intacta.`
          );
        } else {
          toast.error(res.data.reason ?? "Se detectó alteración en la bitácora.");
        }
      }
    } finally {
      setVerifying(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-primary" />
            Bitácora inmutable de auditoría
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Registro append-only con hash SHA-256 encadenado (sin acciones de edición ni borrado)
          </p>
        </div>

        <Button onClick={handleVerify} disabled={verifying} className="gap-2">
          <ShieldCheck className="h-4 w-4" />
          {verifying ? "Verificando..." : "Verificar integridad"}
        </Button>
      </div>

      <Alert variant={verification.valid ? "positive" : "destructive"}>
        {verification.valid ? (
          <CheckCircle2 className="h-4 w-4" />
        ) : (
          <ShieldAlert className="h-4 w-4" />
        )}
        <AlertTitle>
          {verification.valid
            ? `Cadena íntegra (${verification.checkedCount} entradas verificadas)`
            : `Alteración detectada en secuencia #${verification.brokenAtSequence}`}
        </AlertTitle>
        <AlertDescription>
          {verification.valid
            ? "Todos los hashes SHA-256 coinciden con su contenido y con el enlace a la entrada previa."
            : verification.reason}
        </AlertDescription>
      </Alert>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-60" aria-label="Filtrar por tipo de evento">
            <SelectValue placeholder="Tipo de evento" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Todos los eventos</SelectItem>
            {eventTypes.map((t) => (
              <SelectItem key={t} value={t}>
                {t}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Input
          type="date"
          aria-label="Filtrar por fecha"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="w-44"
        />

        {(typeFilter !== "ALL" || dateFilter) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setTypeFilter("ALL");
              setDateFilter("");
            }}
          >
            Limpiar filtros
          </Button>
        )}
      </div>

      {/* Audit Entries */}
      <div className="space-y-2.5">
        {filtered.map((entry) => {
          const transcript =
            typeof entry.payload.originalTranscript === "string"
              ? entry.payload.originalTranscript
              : null;

          return (
            <Card key={entry.id}>
              <CardContent className="p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary" className="font-mono text-xs">
                      #{entry.sequence}
                    </Badge>
                    <Badge
                      variant={
                        entry.type.includes("VOICE")
                          ? "info"
                          : entry.type.includes("VOIDED")
                            ? "destructive"
                            : "outline"
                      }
                      className="text-xs"
                    >
                      {entry.type}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {entry.entityType} · <code className="font-mono">{entry.entityId}</code>
                    </span>
                  </div>
                  <span className="text-xs text-muted-foreground font-mono">
                    {entry.createdAt.replace("T", " ").slice(0, 19)} UTC
                  </span>
                </div>

                {transcript && (
                  <p className="text-sm italic text-foreground bg-accent/40 rounded-lg px-3 py-1.5">
                    Dictado original: &ldquo;{transcript}&rdquo;
                  </p>
                )}

                <pre className="overflow-x-auto rounded-lg bg-muted/50 p-2.5 text-[11px] font-mono text-muted-foreground">
                  {JSON.stringify(entry.payload)}
                </pre>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-muted-foreground">
                  <span>Hash: {entry.hash.slice(0, 24)}…</span>
                  <span>Prev: {entry.previousHash.slice(0, 16)}…</span>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
