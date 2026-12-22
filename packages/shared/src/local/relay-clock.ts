/** The relay sends IMF-fixdate. Date.parse alone also accepts date-only
 * strings, incorrect weekdays and impossible calendar dates such as 31 Feb. */
export function relayDateMs(date: string): number | null {
  const ms = Date.parse(date);
  return Number.isFinite(ms) && new Date(ms).toUTCString() === date ? ms : null;
}

export function relayTime(
  last: { date: string; receivedAtMs: number } | null | undefined,
  monoNow: () => number,
): number | null {
  if (!last) return null;
  const ms = relayDateMs(last.date);
  if (ms === null) return null;
  const age = monoNow() - last.receivedAtMs;
  return Number.isFinite(age) ? ms + Math.max(0, age) : null;
}
