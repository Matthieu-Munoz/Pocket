// A tag's menu (_Renommer l’étiquette_, _Supprimer l’étiquette_), the same on
// both apps, and the words its writes answer with. Pure.
import type { Tag, Transaction } from "../domain/transactions";
import { searchKey } from "../format/search";

export type TagAction = "rename" | "delete";

export const TAG_MENU_COPY = {
  rename: "Renommer l’étiquette",
  delete: "Supprimer l’étiquette",
  renamed: "Étiquette renommée",
  deleted: "Étiquette supprimée",
  /** A rename left empty. */
  nameMissing: "Donne un nom à cette étiquette",
} as const;

/** The menu's items, in order. */
export const TAG_MENU: readonly { kind: TagAction; label: string }[] = [
  { kind: "rename", label: TAG_MENU_COPY.rename },
  { kind: "delete", label: TAG_MENU_COPY.delete },
];

/** The tag a search is for: the one its whole text names, in any case or accent. */
export function searchedTag(tags: readonly Tag[], query: string): Tag | null {
  const key = searchKey(query.trim());
  return (key && tags.find((t) => searchKey(t.name.trim()) === key)) || null;
}

/** Whether only its tags changed: a tag renamed or deleted while it was open. */
export function onlyTagsChanged(was: Transaction, now: Transaction): boolean {
  const rest = ({ tags: _, updatedAt: __, ...tx }: Transaction) =>
    JSON.stringify(tx);
  return was.id === now.id && rest(was) === rest(now);
}

/**
 * The tags of an open form once its operation went from `was` to `now`: the
 * same change on what was typed, so nothing else in the form is lost.
 */
export function retagged(
  typed: readonly string[],
  was: readonly string[],
  now: readonly string[],
): string[] {
  const gone = was.filter((t) => !now.includes(t));
  const added = now.filter((t) => !was.includes(t));
  const renamed = gone.length === 1 && added.length === 1 ? added[0] : null;
  const next = typed.flatMap((t) =>
    gone.includes(t) ? (renamed ? [renamed] : []) : [t],
  );
  return [...new Set(renamed ? next : [...next, ...added])];
}

/**
 * The search once the tag called `was` is called `name`: that name when the
 * search was for the tag, "" when the tag is deleted (`name` null). Null when
 * the search is for something else and stays. An undo passes the name it
 * takes away as `was`.
 */
export function searchWithTag(
  query: string,
  was: string,
  name: string | null,
): string | null {
  const key = searchKey(query.trim());
  return key && key === searchKey(was.trim()) ? (name ?? "") : null;
}
