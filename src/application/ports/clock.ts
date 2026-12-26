import { formatDateInHonduras, isValidCalendarDate, type CalendarDate } from "@/domain/shared/dates";

export interface Clock {
  today(): CalendarDate;
  nowIso(): string;
}

export class SystemHondurasClock implements Clock {
  constructor(private readonly fixedReferenceDate?: string) {}

  today(): CalendarDate {
    const envDate = this.fixedReferenceDate ?? process.env.MONI_REFERENCE_DATE;
    if (envDate && isValidCalendarDate(envDate)) {
      return envDate;
    }
    return formatDateInHonduras(new Date());
  }

  nowIso(): string {
    return new Date().toISOString();
  }
}

export class FixedClock implements Clock {
  constructor(
    private readonly date: CalendarDate,
    private readonly iso = `${date}T12:00:00.000Z`
  ) {}

  today(): CalendarDate {
    return this.date;
  }

  nowIso(): string {
    return this.iso;
  }
}
