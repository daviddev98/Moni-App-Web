"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { CardReminderEvent } from "@/domain/finance/card-reminders";
import { fmtDateShort, fmtMoney } from "@/lib/utils";

const STORAGE_KEY = "moni_dismissed_card_reminders_v1";

interface CardReminderNotifierProps {
  readonly today: string;
  readonly events: readonly CardReminderEvent[];
}

function getDismissedSet(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((item): item is string => typeof item === "string"));
    }
    return new Set();
  } catch {
    return new Set();
  }
}

function markEventsDismissed(keys: readonly string[]) {
  if (typeof window === "undefined") return;
  try {
    const current = getDismissedSet();
    for (const k of keys) current.add(k);
    // Keep only recent 100 keys
    const arr = Array.from(current).slice(-100);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(arr));
  } catch {
    // ignore storage quota errors
  }
}

export function CardReminderNotifier({ today, events }: CardReminderNotifierProps) {
  const router = useRouter();
  const shownRef = React.useRef(false);

  React.useEffect(() => {
    if (shownRef.current || events.length === 0) return;

    const dismissed = getDismissedSet();
    const pendingEvents = events.filter((ev) => {
      const key = `${today}|${ev.cardId}|${ev.eventType}|${ev.eventDate}`;
      return !dismissed.has(key);
    });

    if (pendingEvents.length === 0) return;
    shownRef.current = true;

    const eventKeys = pendingEvents.map(
      (ev) => `${today}|${ev.cardId}|${ev.eventType}|${ev.eventDate}`
    );

    const overdue = pendingEvents.filter((e) => e.status === "VENCIDO").length;
    const dueToday = pendingEvents.filter((e) => e.status === "VENCE_HOY").length;
    const first = pendingEvents[0]!;

    const balanceBits: string[] = [];
    if (first.amountToCoverHnlCents > 0) {
      balanceBits.push(fmtMoney(first.amountToCoverHnlCents, "HNL"));
    }
    if (first.amountToCoverUsdCents > 0) {
      balanceBits.push(fmtMoney(first.amountToCoverUsdCents, "USD"));
    }

    const title =
      overdue > 0
        ? `Tienes ${overdue} ${overdue === 1 ? "tarjeta vencida" : "tarjetas vencidas"} con saldo`
        : dueToday > 0
          ? `Tienes ${dueToday} ${dueToday === 1 ? "evento de tarjeta" : "eventos de tarjetas"} hoy`
          : `Recordatorios de tarjetas (${pendingEvents.length})`;

    const description =
      pendingEvents.length === 1
        ? `${first.cardName}: ${first.eventType === "PAGO" ? "Pago" : "Corte"} el ${fmtDateShort(first.eventDate)}${balanceBits.length > 0 ? ` · Saldo: ${balanceBits.join(" + ")}` : ""}`
        : `${first.cardName} (${fmtDateShort(first.eventDate)}) y ${pendingEvents.length - 1} más.`;

    const notify = overdue > 0 ? toast.error : toast.warning;
    notify(title, {
      description,
      duration: 9000,
      action: {
        label: "Ver tarjetas",
        onClick: () => {
          markEventsDismissed(eventKeys);
          router.push("/tarjetas");
        },
      },
      onDismiss: () => markEventsDismissed(eventKeys),
      onAutoClose: () => markEventsDismissed(eventKeys),
    });
  }, [today, events, router]);

  return null;
}
