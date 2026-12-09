import type { Cents, Id, IsoDate, PlanContext } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import { type AlreadyInput, alreadyRows, preChecked } from "./already";
import { alreadyPreview } from "./preview";

const L = exampleIds.lines;

// Setup as the example world would run it on 10 décembre (setup.md § Data):
// a first month, so nothing carried in. Ordinateur is illustration only.
const excluded = new Set<string>(exampleWorld.baselineExcludes);
const ctx: PlanContext = {
  rules: exampleWorld.rules,
  groups: exampleWorld.groups,
  lines: exampleWorld.lines.filter((l) => !excluded.has(l.id)),
  overrides: [],
  // Whatever the cache holds is not the preview's business.
  transactions: [],
  carried: [],
  pendingTransfers: [],
  pots: exampleWorld.pots.map((p) => ({ ...p, balance: 0, owedBack: 0 })),
  accounts: exampleWorld.accounts,
  closes: [],
};
const today = "2026-12-10" as IsoDate;
const rows = alreadyRows(today, ctx);

const input = (over: Partial<AlreadyInput> = {}): AlreadyInput => ({
  checked: new Set(
    rows.filter((r) => preChecked(r, today)).map((r) => r.line.id),
  ),
  amounts: new Map(),
  total: 27670 as Cents,
  detail: false,
  byLine: new Map(),
  ...over,
});

describe("alreadyPreview (setup.md § Step 6, Reste à dépenser aujourd’hui)", () => {
  it("gives the example's 785,65 €: 2 580 − 1 517,65 − 276,70", () => {
    expect(alreadyPreview(rows, input(), ctx, today)).toBe(78565);
  });

  it("counts a checked line at the amount entered", () => {
    const amounts = new Map<Id, Cents | null>([[L.salaire, 245000 as Cents]]);
    expect(alreadyPreview(rows, input({ amounts }), ctx, today)).toBe(
      78565 + 5000,
    );
  });

  it("counts an unchecked line at its planned amount, whatever was typed", () => {
    const checked = new Set<Id>([L.titresRestaurant]);
    const amounts = new Map<Id, Cents | null>([[L.salaire, 100 as Cents]]);
    expect(alreadyPreview(rows, input({ checked, amounts }), ctx, today)).toBe(
      78565,
    );
  });

  it("a checked line left empty counts at its planned amount until filled", () => {
    const amounts = new Map<Id, Cents | null>([[L.loyer, null]]);
    expect(alreadyPreview(rows, input({ amounts }), ctx, today)).toBe(78565);
  });

  it("an empty day-to-day total spends nothing", () => {
    expect(alreadyPreview(rows, input({ total: null }), ctx, today)).toBe(
      78565 + 27670,
    );
  });

  it("detailed lines above the total count in full (the rest is hors plan)", () => {
    const byLine = new Map<Id, Cents | null>([[L.courses, 30000 as Cents]]);
    expect(
      alreadyPreview(rows, input({ detail: true, byLine }), ctx, today),
    ).toBe(78565 + 27670 - 30000);
    // Closed detail: only the total counts.
    expect(
      alreadyPreview(rows, input({ detail: false, byLine }), ctx, today),
    ).toBe(78565);
  });

  it("ignores what the cache already holds for the month", () => {
    const withCache: PlanContext = {
      ...ctx,
      transactions: exampleWorld.transactions,
      carried: exampleWorld.carried,
    };
    expect(alreadyPreview(rows, input(), withCache, today)).toBe(78565);
  });
});
