import type { Id, IsoDate, Line, MonthKey } from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { ownMonthWorld } from "@pocket/shared/fixtures/own-month";
import { describe, expect, it } from "vitest";
import { subscriptionsView } from "./subscriptions-view";

const NB = " ";
const TODAY = W.today as IsoDate;
const data = {
  rules: W.rules,
  groups: W.groups,
  lines: W.lines,
  overrides: W.overrides,
  accounts: W.accounts,
};

describe("subscriptionsView on the phone (subscriptions.md, from the cache)", () => {
  it("heads with 31,98 € par mois, 383,75 € par an, 3 abonnements", () => {
    const view = subscriptionsView(data, TODAY);
    if (view.kind !== "list") throw new Error("expected the list");
    expect(view.totals.monthly).toBe(`31,98${NB}€ par mois`);
    expect(view.totals.yearly).toBe(`383,75${NB}€ par an`);
    expect(view.totals.count).toBe("3 abonnements");
  });

  it("rows by next payment, each with its group and its amount a month", () => {
    const view = subscriptionsView(data, TODAY);
    if (view.kind !== "list") throw new Error("expected the list");
    expect(
      view.items.map((i) => [
        i.row.name,
        i.row.column.cents,
        i.row.column.unit,
        i.group?.name,
      ]),
    ).toEqual([
      ["Téléphone", 1599, "par mois", "Abonnements"],
      ["Netflix", 1349, "par mois", "Abonnements"],
      ["Stockage en ligne", 250, "par mois", "Abonnements"],
    ]);
    expect(view.footer).toBe(
      "Une dépense à date fixe devient un abonnement avec le réglage « Abonnement ».",
    );
  });

  it("archived and ended subscriptions are out of the rows and the totals", () => {
    const lines = W.lines.map((l): Line => {
      if (l.id === X.lines.netflix)
        return { ...l, archivedAt: "2026-11-30T10:00:00.000Z" };
      if (l.id === X.lines.telephone)
        return { ...l, endMonth: "2026-11" as MonthKey };
      return l;
    });
    const view = subscriptionsView({ ...data, lines }, TODAY);
    if (view.kind !== "list") throw new Error("expected the list");
    expect(view.items.map((i) => i.row.name)).toEqual(["Stockage en ligne"]);
    expect(view.totals.yearly).toBe(`29,99${NB}€ par an`);
    expect(view.totals.monthly).toBe(`2,50${NB}€ par mois`);
    expect(view.totals.count).toBe("1 abonnement");
  });

  it("an end within 12 months: the note keeps it for phone width", () => {
    const lines = W.lines.map((l) =>
      l.id === X.lines.netflix ? { ...l, endMonth: "2027-03" as MonthKey } : l,
    );
    const view = subscriptionsView({ ...data, lines }, TODAY);
    if (view.kind !== "list") throw new Error("expected the list");
    // 15,99 × 12 + 13,49 × 4 (décembre to mars) + 29,99.
    expect(view.totals.yearly).toBe(`275,83${NB}€ par an`);
    expect(view.note?.withEnds).toBe(
      "Calculé sur les 12 prochains mois (Netflix jusqu’à mars 2027)",
    );
  });

  it("an override this month: _13,49 € d’habitude, 15,99 € en décembre_", () => {
    const netflix = X.lines.netflix as Id;
    const view = subscriptionsView(
      {
        ...data,
        overrides: [
          {
            id: "01939a00-0000-7000-8000-00000000b001" as Id,
            lineId: netflix,
            month: "2026-12" as MonthKey,
            amount: 1599,
            createdAt: "2026-12-01T09:00:00.000Z",
            updatedAt: "2026-12-01T09:00:00.000Z",
          },
        ],
      },
      TODAY,
    );
    if (view.kind !== "list") throw new Error("expected the list");
    expect(view.items.find((i) => i.row.lineId === netflix)?.row.usual).toBe(
      `13,49${NB}€ d’habitude, 15,99${NB}€ en décembre`,
    );
  });

  it("a last payment its account's own month moved to janvier: still listed, as the total counts it", () => {
    const own = ownMonthWorld(2, "2027-01" as MonthKey);
    const lines = own.lines.map((l) =>
      l.id === X.lines.netflix
        ? {
            ...l,
            defaultAccountId: X.accounts.carteTitresRestaurant,
            dueDay: 3,
            endMonth: "2026-12" as MonthKey,
          }
        : l,
    );
    const view = subscriptionsView(
      { ...data, accounts: own.accounts, lines },
      "2027-01-06" as IsoDate,
    );
    if (view.kind !== "list") throw new Error("expected the list");
    expect(view.items.map((i) => i.row.name)).toEqual([
      "Téléphone",
      "Stockage en ligne",
      "Netflix",
    ]);
    expect(view.items.at(-1)?.row.next).toBeNull();
    expect(view.totals.count).toBe("3 abonnements");
    expect(view.totals.yearly).toBe(`235,36${NB}€ par an`);
  });

  it("none: no subscription line", () => {
    const lines = W.lines.filter((l) => !l.subscription);
    expect(subscriptionsView({ ...data, lines }, TODAY).kind).toBe("none");
  });
});
