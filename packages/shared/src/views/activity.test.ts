// activityBundle, addBundle, lineHeaderBundle, settingsBundle and
// subscriptionsBundle on the example world: their loaders' reads
// (fixtures/services.json, the server's JSON on the seeded database).
import { describe, expect, it } from "vitest";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { stateFromWorld } from "../fixtures/state-from-world";
import { activityBundle } from "./activity";
import { addBundle } from "./add";
import fixture from "./fixtures/services.json";
import { lineHeaderBundle } from "./line-header";
import { settingsBundle } from "./settings";
import { subscriptionsBundle } from "./subscriptions";

const today = fixture.today as IsoDate;
const json = <T>(v: T): unknown => JSON.parse(JSON.stringify(v));
const state = stateFromWorld(W);

describe("activityBundle", () => {
  it("on stateFromWorld(exampleWorld) equals load-activity.ts's reads on the seeded database", () => {
    const list = activityBundle(state, { today, query: { month: "2026-12" } });
    expect(list.searching).toBe(false);
    expect(json(list.transactions)).toEqual(
      fixture.decembre.filter((t) => t.deletedAt === null),
    );
    expect(json(list.tags)).toEqual(fixture.tags);
    expect(json(list.pendingTransfers)).toEqual(fixture.allPendingTransfers);
    expect(list).toMatchObject({
      month: "2026-12",
      current: "2026-12",
      lateChange: null,
    });

    const search = activityBundle(state, { today, query: { q: "voyage" } });
    const expected = fixture.lists.find((l) => l.query.q === "voyage")?.first;
    expect(search.searching).toBe(true);
    expect(json(search.transactions)).toEqual(expected?.transactions);
    expect(search.allResults).toEqual(search.transactions);

    const nov = activityBundle(state, {
      today,
      query: { month: "2026-11" },
      month: "2026-11" as MonthKey,
      afterClose: true,
    });
    expect(nov.afterClose?.closedAt).toBe(
      fixture.summaries["2026-11"].close?.closedAt,
    );
    expect(nov.lateChange).toBe(fixture.summaries["2026-11"].lateChange);
  });
});

describe("addBundle", () => {
  it("on stateFromWorld(exampleWorld) equals load-add.ts's reads on the seeded database", () => {
    const b = addBundle(state, { today, editId: X.transactions.cadeaux as Id });
    expect(json(b.edit)).toEqual(fixture.transaction);
    expect(json(b.tags)).toEqual(fixture.tags);
    expect(json(b.pots)).toEqual(fixture.pots);
    expect(json(b.pendingTransfers)).toEqual(fixture.allPendingTransfers);
    expect(json(b.accounts)).toEqual([
      ...fixture.accounts,
      ...fixture.archivedAccounts,
    ]);
    expect(b.monthInput.month).toBe("2026-12");
    expect(addBundle(state, { today }).edit).toBeUndefined();
    // _Rembourser_: the purchase by its id, wherever it is dated (LG-57).
    expect(addBundle(state, { today }).refundOf).toBeUndefined();
    expect(
      addBundle(state, { today, refundId: X.transactions.cadeaux as Id })
        .refundOf?.id,
    ).toBe(X.transactions.cadeaux);
  });
});

describe("lineHeaderBundle", () => {
  it("on stateFromWorld(exampleWorld) equals load-line-header.ts's reads on the seeded database", () => {
    const b = lineHeaderBundle(state, { today, lineId: X.lines.courses as Id });
    const progress = fixture.summaries["2026-12"].lines.find(
      (l) => l.lineId === X.lines.courses,
    );
    expect(json(b?.progress)).toEqual(progress);
    expect(b).toMatchObject({
      month: "2026-12",
      current: "2026-12",
      kind: "current",
    });
    expect(b?.planned).toBe(progress?.planned);
    // A bill has no progress: the plain list.
    expect(
      lineHeaderBundle(state, { today, lineId: X.lines.loyer as Id }),
    ).toBeNull();
  });
});

describe("settingsBundle", () => {
  it("on stateFromWorld(exampleWorld) equals load-settings.ts's reads on the seeded database", () => {
    const b = settingsBundle(state, { today });
    expect(json(b.settings)).toEqual(fixture.settings.settings);
    expect(json(b.rules)).toEqual(fixture.settings.rules);
    expect(json(b.accounts)).toEqual(fixture.accounts);
    expect(b).toMatchObject({
      setupDone: true,
      defaultAccountId: X.accounts.compteCourant,
    });
  });
});

describe("subscriptionsBundle", () => {
  it("on stateFromWorld(exampleWorld) equals load-subscriptions.ts's reads on the seeded database", () => {
    const b = subscriptionsBundle(state, { today });
    if (b.kind !== "list") throw new Error("none");
    expect(json(b.response)).toEqual(fixture.subscriptions);
    expect(json(b.groups)).toEqual([
      ...fixture.groups,
      ...fixture.archivedGroups,
    ]);
    expect(json(b.overrides)).toEqual(
      (fixture.lines.overrides as { month: string }[]).filter(
        (o) => o.month === "2026-12",
      ),
    );
  });
});
