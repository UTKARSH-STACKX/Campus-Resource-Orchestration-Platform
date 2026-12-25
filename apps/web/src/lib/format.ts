export function titleCase(value: string) {
  return value.toLowerCase().replaceAll('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
export function formatDate(value: string | Date, options: Intl.DateTimeFormatOptions = {}) {
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata', ...options }).format(new Date(value));
}
export function formatTime(value: string | Date) {
  return new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).format(new Date(value));
}
export function formatRange(start: string, end: string) { return `${formatDate(start)} · ${formatTime(start)} – ${formatTime(end)}`; }
export function initials(name = 'Campus User') { return name.split(' ').filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join(''); }
export function todayLocal() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const get = (key: string) => parts.find((part) => part.type === key)?.value || '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}
export function localDateTimeToIso(date: string, time: string) {
  return new Date(`${date}T${time}:00+05:30`).toISOString();
}
export function prettyError(error: unknown) { return error instanceof Error ? error.message : 'Something went wrong. Please try again.'; }
