export function calendarDate(day: string): Date;
export function calendarDate(day?: string): Date | undefined;
export function calendarDate(day?: string): Date | undefined {
  return day ? new Date(`${day}T12:00:00.000Z`) : undefined;
}
