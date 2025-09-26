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
