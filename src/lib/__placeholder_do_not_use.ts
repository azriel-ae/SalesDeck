/**
 * "2026-11" → "2026-10" — the key of the month before it.
 */
export function prevMonthKey(m: string): string {
  const mm = /^(\d{4})-(\d{2})$/.exec(m);
  if (!mm) return "";
  const d = new Date(Number(mm[1]), Number(mm[2]) - 2, 1, 12);
  return monthOf(d);
}
