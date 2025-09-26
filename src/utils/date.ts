export function addDays(date: Date | string | number, days: number): Date {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

export function toIsoDate(d: Date | string | number): string {
  const dt = new Date(d);
  return dt.toISOString().split('T')[0] as string;
}

export function endOfDayIso(d: Date | string | number): string {
  const dt = new Date(d);
  dt.setUTCHours(23, 59, 59, 999);
  return dt.toISOString();
}

import { subDays } from 'date-fns';
import { utcToZonedTime, zonedTimeToUtc } from 'date-fns-tz';

export function dueDateFromEndDate(
  endDateIso: string,
  daysBefore: number,
  hourLocal: number,
  timeZone: string,
): string {
  const endUtc = new Date(endDateIso);
  const endInZone = utcToZonedTime(endUtc, timeZone);
  const localDue = subDays(endInZone, daysBefore);
  localDue.setHours(hourLocal, 0, 0, 0);
  const dueUtc = zonedTimeToUtc(localDue, timeZone);
  return dueUtc.toISOString();
}
