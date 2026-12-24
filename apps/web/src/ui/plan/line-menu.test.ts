import { describe, expect, it } from "vitest";
import { menuLayout } from "@/ui/system/menu";
import { type LineMenuActions, lineMenuSections } from "./line-menu";

const act = () => {};
const all: LineMenuActions = {
  operations: "/activity?month=2026-12&period=counted#focus=l",
  addExpense: "/add#line=l",
  takeFrom: act,
  postpone: { label: "Déplacer en janvier", onSelect: act },
  skip: act,
  places: [{ name: "Voyage", href: "/accounts/pots/p", icon: "savings" }],
  rename: act,
  duplicate: act,
  moveUp: act,
  moveDown: act,
  archive: act,
  remove: act,
  group: null,
};
const labels = (actions: LineMenuActions) =>
  menuLayout({ sections: lineMenuSections(actions) }).drawn.map((i) => i.label);

describe("a line's menu, the same from its row and its editor", () => {
  it("draws this month's actions, the line's own, then Supprimer last", () => {
    expect(labels(all)).toEqual([
      "Voir les opérations",
      "Ajouter une dépense",
      "Prendre sur une autre ligne",
      "Déplacer en janvier",
      "Pas ce mois-ci",
      "Voir Voyage",
      "Renommer",
      "Dupliquer",
      "Monter",
      "Descendre",
      "Archiver la ligne",
      "Supprimer la ligne",
    ]);
  });

  it("leaves out what can't be used now", () => {
    expect(
      labels({
        ...all,
        addExpense: null,
        takeFrom: null,
        postpone: null,
        skip: null,
        places: [],
        moveUp: null,
        moveDown: null,
      }),
    ).toEqual([
      "Voir les opérations",
      "Renommer",
      "Dupliquer",
      "Archiver la ligne",
      "Supprimer la ligne",
    ]);
  });

  it("heads a one-line group's actions with Groupe, before Supprimer (P4)", () => {
    const sections = lineMenuSections({
      ...all,
      group: [{ label: "Modifier le groupe" }],
    });
    expect(sections.map((s) => s.title)).toEqual([
      undefined,
      undefined,
      "Groupe",
      undefined,
    ]);
    expect(
      labels({ ...all, group: [{ label: "Modifier le groupe" }] }),
    ).toEqual(expect.arrayContaining(["Modifier le groupe"]));
  });
});
