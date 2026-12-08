// Where the title swipe goes (02-color § The highlighter; rebrand spec
// § Surligneur): under the first word of a top-level screen's title. A first
// word of fewer than two letters (_À venir_) takes the next word along, so
// the swipe never sits under a single letter.

const letters = (word: string) => (word.match(/\p{L}/gu) ?? []).length;

/** `Lignes archivées` → `Lignes` + ` archivées`; `À venir` → `À venir` + ``. */
export function splitTitleSwipe(title: string): [swiped: string, rest: string] {
  const match = /^(\S+)(\s+\S+)?([\s\S]*)$/.exec(title);
  if (!match) return [title, ""];
  const [, first = "", second = "", rest = ""] = match;
  if (second && letters(first) < 2) return [first + second, rest];
  return [first, second + rest];
}
