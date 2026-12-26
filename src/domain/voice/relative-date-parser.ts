import {
  addDays,
  compareDates,
  daysBetween,
  getDayOfWeek,
  parseCalendarDate,
  toClampedCalendarDate,
  type CalendarDate,
} from "../shared/dates";
import { stripAccents } from "./text-normalizer";

export interface RelativeDateParseResult {
  readonly date: CalendarDate;
  readonly explicit: boolean;
  readonly confidence: number;
  readonly matchedText: string | null;
  readonly isFutureDate: boolean;
}

const MONTH_NAME_TO_NUM: Readonly<Record<string, number>> = {
  enero: 1,
  ene: 1,
  febrero: 2,
  feb: 2,
  marzo: 3,
  mar: 3,
  abril: 4,
  abr: 4,
  mayo: 5,
  may: 5,
  junio: 6,
  jun: 6,
  julio: 7,
  jul: 7,
  agosto: 8,
  ago: 8,
  septiembre: 9,
  setiembre: 9,
  sep: 9,
  octubre: 10,
  oct: 10,
  noviembre: 11,
  nov: 11,
  diciembre: 12,
  dic: 12,
};

const WEEKDAY_NAME_TO_DOW: Readonly<Record<string, number>> = {
  domingo: 0,
  lunes: 1,
  martes: 2,
  miercoles: 3,
  jueves: 4,
  viernes: 5,
  sabado: 6,
};

export interface RelativeDateOptions {
  readonly isPastContext?: boolean;
  readonly isFutureContext?: boolean;
}

export function parseRelativeDate(
  text: string,
  today: CalendarDate,
  options: RelativeDateOptions = {}
): RelativeDateParseResult {
  const folded = stripAccents(text.toLowerCase());
  const parsedToday = parseCalendarDate(today);
  if (!parsedToday.ok) {
    throw new Error(`Fecha "today" inválida: ${today}`);
  }
  const { year: todayYear, month: todayMonth } = parsedToday.value;

  // 1. Anteayer / antier (check BEFORE ayer so "anteayer" doesn't match "ayer")
  const anteayerMatch = /\b(anteayer|antier)\b/.exec(folded);
  if (anteayerMatch) {
    const date = addDays(today, -2);
    return {
      date,
      explicit: true,
      confidence: 0.96,
      matchedText: anteayerMatch[0],
      isFutureDate: false,
    };
  }

  // 2. Ayer
  const ayerMatch = /\bayer\b/.exec(folded);
  if (ayerMatch) {
    const date = addDays(today, -1);
    return {
      date,
      explicit: true,
      confidence: 0.98,
      matchedText: ayerMatch[0],
      isFutureDate: false,
    };
  }

  // 3. Mañana
  const mananaMatch = /\bmanana\b/.exec(folded);
  if (mananaMatch) {
    const date = addDays(today, 1);
    return {
      date,
      explicit: true,
      confidence: 0.96,
      matchedText: mananaMatch[0],
      isFutureDate: true,
    };
  }

  // 4. Hoy
  const hoyMatch = /\bhoy\b/.exec(folded);
  if (hoyMatch) {
    return {
      date: today,
      explicit: true,
      confidence: 0.98,
      matchedText: hoyMatch[0],
      isFutureDate: false,
    };
  }

  // 5. Explicit day + month: "el 30 de diciembre", "6 de enero", "el 15 de marzo de 2027"
  const monthNamesPattern = Object.keys(MONTH_NAME_TO_NUM).join("|");
  const dayMonthRegex = new RegExp(
    `\\b(?:el\\s+)?(\\d{1,2})\\s+de\\s+(${monthNamesPattern})(?:\\s+(?:de|del)\\s+(\\d{4}))?\\b`
  );
  const dmMatch = dayMonthRegex.exec(folded);
  if (dmMatch) {
    const day = Number(dmMatch[1]);
    const monthName = dmMatch[2] ?? "";
    const month = MONTH_NAME_TO_NUM[monthName];
    const explicitYear = dmMatch[3] ? Number(dmMatch[3]) : null;

    if (month && day >= 1 && day <= 31) {
      let resolvedYear = explicitYear ?? todayYear;

      if (explicitYear === null) {
        const sameYearCandidate = toClampedCalendarDate(todayYear, month, day);
        if (options.isFutureContext) {
          if (compareDates(sameYearCandidate, today) < 0) {
            resolvedYear = todayYear + 1;
          }
        } else if (options.isPastContext) {
          if (compareDates(sameYearCandidate, today) > 0) {
            resolvedYear = todayYear - 1;
          }
        } else {
          // Neutral: choose closest calendar date among year-1, year, year+1
          const prevYear = toClampedCalendarDate(todayYear - 1, month, day);
          const nextYear = toClampedCalendarDate(todayYear + 1, month, day);
          const dPrev = Math.abs(daysBetween(today, prevYear));
          const dCurr = Math.abs(daysBetween(today, sameYearCandidate));
          const dNext = Math.abs(daysBetween(today, nextYear));
          if (dPrev < dCurr && dPrev <= dNext) {
            resolvedYear = todayYear - 1;
          } else if (dNext < dCurr && dNext < dPrev) {
            resolvedYear = todayYear + 1;
          }
        }
      }

      const resolved = toClampedCalendarDate(resolvedYear, month, day);
      return {
        date: resolved,
        explicit: true,
        confidence: 0.94,
        matchedText: dmMatch[0],
        isFutureDate: compareDates(resolved, today) > 0,
      };
    }
  }

  // 6. Weekday: "el lunes", "el viernes", "proximo lunes"
  const weekdayPattern = Object.keys(WEEKDAY_NAME_TO_DOW).join("|");
  const weekdayRegex = new RegExp(`\\b(el|este|proximo|pasado)\\s+(${weekdayPattern})\\b`);
  const wdMatch = weekdayRegex.exec(folded);
  if (wdMatch) {
    const qualifier = wdMatch[1] ?? "el";
    const wdName = wdMatch[2] ?? "";
    const targetDow = WEEKDAY_NAME_TO_DOW[wdName];
    if (targetDow !== undefined) {
      const todayDow = getDayOfWeek(today);
      const isFuture = qualifier === "proximo" || Boolean(options.isFutureContext);
      let delta: number;
      if (isFuture) {
        delta = (targetDow - todayDow + 7) % 7;
        if (delta === 0) delta = 7;
      } else {
        // Most recent past weekday
        delta = -((todayDow - targetDow + 7) % 7);
        if (delta === 0 && qualifier !== "este") delta = -7;
      }
      const resolved = addDays(today, delta);
      return {
        date: resolved,
        explicit: true,
        confidence: 0.88,
        matchedText: wdMatch[0],
        isFutureDate: compareDates(resolved, today) > 0,
      };
    }
  }

  // 7. Day of month alone: "el 15", "el día 30"
  const dayOnlyMatch = /\b(?:el\s+dia|el)\s+(\d{1,2})\b/.exec(folded);
  if (dayOnlyMatch) {
    const day = Number(dayOnlyMatch[1]);
    if (day >= 1 && day <= 31) {
      let resolved = toClampedCalendarDate(todayYear, todayMonth, day);
      if (options.isFutureContext && compareDates(resolved, today) < 0) {
        const nextMonth = todayMonth === 12 ? 1 : todayMonth + 1;
        const nextYear = todayMonth === 12 ? todayYear + 1 : todayYear;
        resolved = toClampedCalendarDate(nextYear, nextMonth, day);
      } else if (options.isPastContext && compareDates(resolved, today) > 0) {
        const prevMonth = todayMonth === 1 ? 12 : todayMonth - 1;
        const prevYear = todayMonth === 1 ? todayYear - 1 : todayYear;
        resolved = toClampedCalendarDate(prevYear, prevMonth, day);
      }
      return {
        date: resolved,
        explicit: true,
        confidence: 0.8,
        matchedText: dayOnlyMatch[0],
        isFutureDate: compareDates(resolved, today) > 0,
      };
    }
  }

  // Default: today
  return {
    date: today,
    explicit: false,
    confidence: 0.85,
    matchedText: null,
    isFutureDate: false,
  };
}
