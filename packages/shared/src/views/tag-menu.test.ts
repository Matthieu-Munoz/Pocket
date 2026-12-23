import { expect, it } from "vitest";
import type { Tag, Transaction } from "../domain/transactions";
import {
  onlyTagsChanged,
  retagged,
  searchedTag,
  searchWithTag,
  TAG_MENU,
} from "./tag-menu";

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

it("an open form follows its tag's rename, its undo and its delete, with what was typed", () => {
  const was = ["Léa", "Noël"];
  expect(retagged(["Léa", "Neuf"], was, ["Travaux", "Noël"])).toEqual([
    "Travaux",
    "Neuf",
  ]);
  // Taken off in the form: it stays off.
  expect(retagged(["Noël"], was, ["Travaux", "Noël"])).toEqual(["Noël"]);
  // Onto a tag it has already.
  expect(retagged(was, was, ["Noël"])).toEqual(["Noël"]);
  expect(retagged([], ["Noël"], was)).toEqual(["Léa"]);
});

it("tells a change of tags alone from any other", () => {
  const tx = { id: "t", amount: 100, tags: ["Léa"], updatedAt: "1" };
  const of = (over: object) => ({ ...tx, ...over }) as unknown as Transaction;
  const change = { tags: ["Travaux"], updatedAt: "2" };
  expect(onlyTagsChanged(of({}), of(change))).toBe(true);
  expect(onlyTagsChanged(of({}), of({ ...change, amount: 200 }))).toBe(false);
  expect(onlyTagsChanged(of({}), of({ ...change, id: "u" }))).toBe(false);
});
