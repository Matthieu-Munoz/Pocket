// A tag's menu (_Renommer l’étiquette_, _Supprimer l’étiquette_), the same on
// both apps, and the words its writes answer with. Pure.
import type { Tag } from "../domain/transactions";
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
