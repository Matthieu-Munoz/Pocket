import { expect, it } from "vitest";
import type { Tag } from "../domain/transactions";
import { searchedTag, TAG_MENU } from "./tag-menu";

const tag = (name: string) => ({ id: name, name }) as unknown as Tag;
const tags = [tag("Léa"), tag("vacances été")];

it("renames, then deletes", () => {
  expect(TAG_MENU.map((i) => i.label)).toEqual([
    "Renommer l’étiquette",
    "Supprimer l’étiquette",
  ]);
});

it("knows the tag a search is for: its whole text, in any case or accent", () => {
  expect(searchedTag(tags, " lea ")).toBe(tags[0]);
  expect(searchedTag(tags, "Vacances ete")).toBe(tags[1]);
  for (const q of ["", " ", "lé", "Léa 42"])
    expect(searchedTag(tags, q)).toBeNull();
});
