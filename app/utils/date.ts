const formatter = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'UTC',
  year: 'numeric',
  month: 'long',
  day: 'numeric'
});

/** «14 ноября 2026 г.» из строки `YYYY-MM-DD` или `Date`. */
export function formatDate(date: string | Date): string {
  return formatter.format(new Date(date));
}
