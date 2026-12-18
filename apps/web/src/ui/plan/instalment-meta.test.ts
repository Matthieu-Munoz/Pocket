import type { MonthKey } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import { instalmentViews, withInstalmentMeta } from "./instalment-meta";
import { rowText } from "./line-meta.testing";

const DEC = "2026-12" as MonthKey;
const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");

const ordinateur = exampleWorld.lines.find((l) => l.name === "Ordinateur");
if (!ordinateur) throw new Error("no Ordinateur");

const ctx = {
  current: DEC,
  rules: exampleWorld.rules,
  overrides: exampleWorld.overrides,
  accounts: exampleWorld.accounts,
  // Every live row on the line, from every month (instalmentProgress).
  transactions: exampleWorld.transactions,
};

describe("instalmentViews (plan.md § Instalment purchase)", () => {
  const views = instalmentViews(exampleWorld.lines, ctx);

  it("only instalment lines", () => {
    expect([...views.keys()]).toEqual([ordinateur.id]);
  });

  it("Ordinateur: the compact meta and the editor's full progress", () => {
    const view = views.get(ordinateur.id);
    expect(view?.compact.title).toBe("2 paiements sur 4");
    expect(plain(view?.full.title ?? "")).toBe(
      "Ordinateur : 2 paiements sur 4",
    );
    expect(view?.full.paid.replace(/ /g, " ")).toBe(
      "Déjà payé 600,00 €".replace(/ €/, " €"),
    );
    expect(view?.full.bar?.kind).toBe("segments");
  });
});

describe("withInstalmentMeta: the Plan row's meta", () => {
  it("replaces the schedule with _2 paiements sur 4_ and says it", () => {
    const row = {
      line: ordinateur,
      amount: ordinateur.amount,
      override: null,
      carried: 0,
      occurs: true,
      archived: false,
      notDue: null,
    };
    const base = rowText(row, { month: DEC, current: DEC });
    const text = withInstalmentMeta(
      base,
      instalmentViews(exampleWorld.lines, ctx).get(ordinateur.id),
    );
    expect(text.meta.text).toBe("2 paiements sur 4");
    expect(text.meta.segments).toBe(null);
    expect(plain(text.label)).toMatch(/^Ordinateur, .*2 paiements sur 4\.$/);
  });

  it("no progress: the row text as is", () => {
    const row = {
      line: ordinateur,
      amount: 30000,
      override: null,
      carried: 0,
      occurs: true,
      archived: false,
      notDue: null,
    };
    const base = rowText(row, { month: DEC, current: DEC });
    expect(withInstalmentMeta(base, undefined)).toBe(base);
  });
});
