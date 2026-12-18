// French count words and day numbers, once for both apps (RC15, RW8).
// 09-content § Numbers: 0 and 1 take the singular (_0 compte_, _1 compte_,
// _2 comptes_); the first of the month is _1er_.

/**
 * The word for `n` things: `one` for 0 and 1 (and their negatives), `many`
 * from 2 (`one` + _s_ unless given). Only the word: _3 ${plural(3, "compte")}_.
 */
export function plural(n: number, one: string, many = `${one}s`): string {
  return Math.abs(n) < 2 ? one : many;
}

/** A day of the month in French: _1er_, _2_ … _31_. */
export function dayOrdinal(day: number): string {
  return day === 1 ? "1er" : String(day);
}
