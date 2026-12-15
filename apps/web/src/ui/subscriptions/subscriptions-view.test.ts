import {
  type Id,
  type Line,
  type LineOverride,
  type MonthKey,
  type SubscriptionsResponse,
  subscriptionTotals,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import { subscriptionsView } from "./subscriptions-view";

const NB = " ";
const DEC = "2026-12" as MonthKey;

/** What `GET subscriptions` answers on the example world (listSubscriptions). */
function response(lines: Line[] = W.lines): SubscriptionsResponse {
  const subs = lines.filter(
    (l) =>
      l.kind === "bill" &&
      l.subscription &&
      l.archivedAt === null &&
      (l.endMonth === null || l.endMonth >= DEC),
  );
  const ctx = {
    rules: W.rules,
    groups: W.groups,
    lines: subs,
    overrides: [],
    transactions: [],
    carried: [],
    pendingTransfers: [],
    pots: [],
    accounts: [],
    closes: [],
  };
  return { lines: subs, ...subscriptionTotals(subs, DEC, ctx) };
}

const args = {
  month: DEC,
  current: DEC,
  groups: W.groups,
  overrides: [] as LineOverride[],
  calendar: { rules: W.rules, accounts: W.accounts },
};

describe("subscriptionsView (subscriptions.md, the example)", () => {
  it("heads with 31,98 € par mois, 383,75 € par an, 3 abonnements", () => {
    const view = subscriptionsView(response(), args);
    if (view.kind !== "list") throw new Error("expected the list");
    expect(view.totals.monthly).toBe(`31,98${NB}€ par mois`);
    expect(view.totals.yearly).toBe(`383,75${NB}€ par an`);
    expect(view.totals.count).toBe("3 abonnements");
    expect(view.totals.spoken).toBe(
      `Abonnements${NB}: 31 euros 98 prévus par mois, 383 euros 75 par an, 3 abonnements.`,
    );
  });

  it("lists the rows by monthly equivalent, each with its group, and the footer", () => {
    const view = subscriptionsView(response(), args);
    if (view.kind !== "list") throw new Error("expected the list");
    expect(view.items.map((i) => [i.row.name, i.row.unit])).toEqual([
      ["Téléphone", "par mois"],
      ["Netflix", "par mois"],
      ["Stockage en ligne", `par an (2,50${NB}€ par mois)`],
    ]);
    expect(view.items.every((i) => i.group?.name === "Abonnements")).toBe(true);
    expect(view.footer).toBe(
      "Une dépense à date fixe devient un abonnement avec le réglage « Abonnement ».",
    );
    expect(view.note).toBeNull();
  });

  it("an override this month shows under the name", () => {
    const netflix = X.lines.netflix as Id;
    const view = subscriptionsView(response(), {
      ...args,
      overrides: [
        {
          id: "01939a00-0000-7000-8000-00000000b001" as Id,
          lineId: netflix,
          month: DEC,
          amount: 1599,
          createdAt: "2026-12-01T09:00:00.000Z",
          updatedAt: "2026-12-01T09:00:00.000Z",
        },
      ],
    });
    if (view.kind !== "list") throw new Error("expected the list");
    const row = view.items.find((i) => i.row.lineId === netflix)?.row;
    expect(row?.usual).toBe(`13,49${NB}€ d’habitude, 15,99${NB}€ en décembre`);
  });

  it("a subscription ending within 12 months adds the note, with its end for phone width", () => {
    const lines = W.lines.map((l) =>
      l.id === X.lines.netflix ? { ...l, endMonth: "2027-03" as MonthKey } : l,
    );
    const view = subscriptionsView(response(lines), args);
    if (view.kind !== "list") throw new Error("expected the list");
    expect(view.note?.text).toBe("Calculé sur les 12 prochains mois");
    expect(view.note?.withEnds).toBe(
      "Calculé sur les 12 prochains mois (Netflix jusqu’à mars 2027)",
    );
  });

  it("none: no subscription, or no plan before setup", () => {
    expect(
      subscriptionsView({ lines: [], monthly: 0, yearly: 0 }, args).kind,
    ).toBe("none");
    expect(subscriptionsView(null, args).kind).toBe("none");
  });
});
