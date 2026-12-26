"use client";

import { AlertTriangle, BellOff, CalendarClock, CheckCircle2, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  CARD_REMINDER_STATUS_LABELS,
  type CardReminderStatus,
} from "@/domain/finance/card-reminders";

interface CardReminderBadgeProps {
  readonly status: CardReminderStatus;
  readonly daysRemaining?: number | null;
}

export function CardReminderBadge({ status, daysRemaining }: CardReminderBadgeProps) {
  const baseLabel = CARD_REMINDER_STATUS_LABELS[status];
  let detail = baseLabel;

  if (status === "VENCIDO" && typeof daysRemaining === "number" && daysRemaining < 0) {
    const absDays = Math.abs(daysRemaining);
    detail = `Vencido hace ${absDays} ${absDays === 1 ? "día" : "días"}`;
  } else if (
    (status === "PAGO_PROXIMO" || status === "CORTE_PROXIMO") &&
    typeof daysRemaining === "number" &&
    daysRemaining > 0
  ) {
    detail = `${baseLabel} · en ${daysRemaining} ${daysRemaining === 1 ? "día" : "días"}`;
  }

  switch (status) {
    case "VENCIDO":
      return (
        <Badge variant="destructive" className="gap-1">
          <AlertTriangle className="h-3 w-3" />
          {detail}
        </Badge>
      );
    case "VENCE_HOY":
      return (
        <Badge variant="warning" className="gap-1">
          <Clock className="h-3 w-3" />
          {detail}
        </Badge>
      );
    case "PAGO_PROXIMO":
      return (
        <Badge variant="warning" className="gap-1">
          <CalendarClock className="h-3 w-3" />
          {detail}
        </Badge>
      );
    case "CORTE_PROXIMO":
      return (
        <Badge variant="info" className="gap-1">
          <CalendarClock className="h-3 w-3" />
          {detail}
        </Badge>
      );
    case "AL_DIA":
      return (
        <Badge variant="positive" className="gap-1">
          <CheckCircle2 className="h-3 w-3" />
          {detail}
        </Badge>
      );
    case "SIN_RECORDATORIOS":
      return (
        <Badge variant="secondary" className="gap-1 text-muted-foreground">
          <BellOff className="h-3 w-3" />
          {detail}
        </Badge>
      );
  }
}
