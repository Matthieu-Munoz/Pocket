// Quick add (docs/superpowers/specs/2026-12-10-quick-add-design.md § Emoji):
// the emoji guessed for a new name (_Créer « Pressing »_), and the emoji
// sheet's search by keyword. Both read the set's French keywords, folded
// with `searchKey`, so the phone and the web guess alike.
import { EXPENSE_EMOJI_SET, type ExpenseEmoji } from "../domain/expense-emoji";
import type { Transaction } from "../domain/transactions";
import { searchKey } from "../format/search";

/** Name words shorter than this guess nothing (_de_, _la_, _le_, _du_). */
const MIN_WORD = 3;
/** A prefix match needs its shorter side at least this long (_pharma_ → 💊). */
const MIN_PREFIX = 4;

/** Folded words: split on anything that isn't a letter, a digit or a hyphen. */
function words(text: string): string[] {
  return searchKey(text)
    .split(/[^\p{L}\p{N}-]+/u)
    .filter((w) => w !== "");
}

/** A word and, when it has hyphens, its parts (_station-service_, _station_, _service_). */
function withParts(word: string): string[] {
  const parts = word.split("-").filter((p) => p !== "");
  return parts.length > 1 ? [word, ...parts] : [word];
}

/**
 * The emoji for a new name, or null (the dashed avatar). First, in set
 * order, an emoji with a keyword equal to a word of the name; else one with a
 * keyword that starts a word (_pharmacies_) or that a word starts
 * (_pharma_), the shorter side at least 4 characters. Case and accents are
 * ignored; words under 3 characters guess nothing. `set` is for tests.
 */
export function guessEmoji(
  name: string,
  set: readonly ExpenseEmoji[] = EXPENSE_EMOJI_SET,
): string | null {
  const nameWords = words(name)
    .flatMap(withParts)
    .filter((w) => w.length >= MIN_WORD);
  if (nameWords.length === 0) return null;
  const exact = set.find((e) => e.keywords.some((k) => nameWords.includes(k)));
  if (exact) return exact.emoji;
  const prefix = set.find((e) =>
    e.keywords.some((k) =>
      nameWords.some(
        (w) =>
          Math.min(w.length, k.length) >= MIN_PREFIX &&
          (w.startsWith(k) || k.startsWith(w)),
      ),
    ),
  );
  return prefix?.emoji ?? null;
}

/**
 * The emoji sheet's search: the set's emojis, in grid order, where every
 * word of the query starts one of the emoji's keywords (or a part of a
 * hyphenated one: _dej_ finds _petit-dejeuner_). Case and accents ignored;
 * an empty or blank query returns the whole set. `set` is for tests.
 */
export function searchEmojis(
  query: string,
  set: readonly ExpenseEmoji[] = EXPENSE_EMOJI_SET,
): string[] {
  const queryWords = words(query);
  return set
    .filter((e) => {
      const keys = e.keywords.flatMap(withParts);
      return queryWords.every((q) => keys.some((k) => k.startsWith(q)));
    })
    .map((e) => e.emoji);
}

/**
 * The emoji sheet's _Récents_: the last 12 distinct emojis used, newest
 * first (by date, then saved time), deleted rows left out. Both apps.
 */
export function recentEmojis(
  transactions: Pick<
    Transaction,
    "date" | "createdAt" | "emoji" | "deletedAt"
  >[],
  max = 12,
): string[] {
  const used = transactions
    .filter((t) => t.deletedAt === null && t.emoji)
    .sort((a, b) =>
      a.date !== b.date
        ? a.date < b.date
          ? 1
          : -1
        : a.createdAt < b.createdAt
          ? 1
          : a.createdAt > b.createdAt
            ? -1
            : 0,
    );
  const out: string[] = [];
  for (const t of used) {
    if (out.length === max) break;
    if (t.emoji && !out.includes(t.emoji)) out.push(t.emoji);
  }
  return out;
}
