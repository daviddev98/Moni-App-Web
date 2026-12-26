import {
  addDays,
  compareDates,
  parseCalendarDate,
  shiftMonth,
  toClampedCalendarDate,
  type CalendarDate,
} from "../shared/dates";

export type RecurrenceFrequency = "NINGUNA" | "MENSUAL" | "QUINCENAL";

export interface RecurrenceRuleSource {
  readonly id: string;
  readonly expectedDate: CalendarDate;
  readonly recurrence: RecurrenceFrequency;
  readonly status: "PENDIENTE" | "CONFIRMADO" | "CANCELADO";
}

export interface GeneratedOccurrence {
  readonly sourcePlannedId: string;
  readonly occurrenceDate: CalendarDate;
  readonly isOriginal: boolean;
}

/**
 * Generates future occurrences for a planned movement within [fromDate, horizonDate] inclusive.
 * - MENSUAL: preserves anchor day-of-month, clamping to month-end (e.g. 31 -> 28/29/30) without drift.
 * - QUINCENAL: every 15 calendar days (or standard 15/30? Wait: 14 or 15 days; in Honduras
 *   "quincenal" is either every 15 days or 15 & end-of-month; adding 15 days or matching 15/last-day:
 *   let's use exact 15-day increments from anchor date so it's deterministic and predictable for any start date!).
 * - Excludes dates in `confirmedOrExistingDates` so confirmed or already-persisted occurrences are never duplicated.
 */
export function expandRecurrenceOccurrences(
  source: RecurrenceRuleSource,
  horizonDate: CalendarDate,
  confirmedOrExistingDates: ReadonlySet<CalendarDate> = new Set()
): GeneratedOccurrence[] {
  if (source.status === "CANCELADO") return [];
  if (compareDates(source.expectedDate, horizonDate) > 0) return [];

  const results: GeneratedOccurrence[] = [];
  const seen = new Set<CalendarDate>();

  // If the original planned movement is PENDIENTE, include it (unless explicitly duplicated)
  if (source.status === "PENDIENTE" && !confirmedOrExistingDates.has(source.expectedDate)) {
    results.push({
      sourcePlannedId: source.id,
      occurrenceDate: source.expectedDate,
      isOriginal: true,
    });
    seen.add(source.expectedDate);
  } else {
    // Original was already confirmed -> mark its date seen so it's not regenerated
    seen.add(source.expectedDate);
  }

  if (source.recurrence === "NINGUNA") {
    return results;
  }

  const parsedAnchor = parseCalendarDate(source.expectedDate);
  if (!parsedAnchor.ok) return results;

  const MAX_ITERATIONS = 240; // safety guard (~20 years monthly / ~10 years biweekly)

  if (source.recurrence === "MENSUAL") {
    for (let step = 1; step <= MAX_ITERATIONS; step++) {
      const shifted = shiftMonth(parsedAnchor.value.year, parsedAnchor.value.month, step);
      const nextDate = toClampedCalendarDate(shifted.year, shifted.month, parsedAnchor.value.day);
      if (compareDates(nextDate, horizonDate) > 0) break;
      if (!seen.has(nextDate) && !confirmedOrExistingDates.has(nextDate)) {
        seen.add(nextDate);
        results.push({
          sourcePlannedId: source.id,
          occurrenceDate: nextDate,
          isOriginal: false,
        });
      }
    }
  } else if (source.recurrence === "QUINCENAL") {
    let cursor = source.expectedDate;
    for (let step = 1; step <= MAX_ITERATIONS; step++) {
      cursor = addDays(cursor, 15);
      if (compareDates(cursor, horizonDate) > 0) break;
      if (!seen.has(cursor) && !confirmedOrExistingDates.has(cursor)) {
        seen.add(cursor);
        results.push({
          sourcePlannedId: source.id,
          occurrenceDate: cursor,
          isOriginal: false,
        });
      }
    }
  }

  return results;
}
