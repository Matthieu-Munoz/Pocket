import { expect, it } from "vitest";
import type { Tag } from "../domain/transactions";
import { searchedTag, searchWithTag, TAG_MENU } from "./tag-menu";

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

it("a search that names a tag follows its rename and its undo, and is cleared by its delete", () => {
  expect(searchWithTag("lea", "Léa", "Travaux")).toBe("Travaux");
  expect(searchWithTag("Travaux", "Travaux", "Léa")).toBe("Léa");
  expect(searchWithTag(" Léa ", "Léa", null)).toBe("");
  for (const q of ["", "Léa 42", "courses"])
    expect(searchWithTag(q, "Léa", "Travaux")).toBeNull();
});
