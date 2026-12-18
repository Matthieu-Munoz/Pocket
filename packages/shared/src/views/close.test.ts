// closeBundle on the example world: load-close.ts's reads (fixtures/services.json),
// with the month's overrides, and the close equations the seed gives.
import { describe, expect, it } from "vitest";
import type { IsoDate, MonthKey } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { stateFromWorld } from "../fixtures/state-from-world";
import { closeBundle } from "./close";
import fixture from "./fixtures/services.json";
import { logAutomaticForTest, TestStore } from "./testing";

const today = fixture.today as IsoDate;
const json = <T>(v: T): unknown => JSON.parse(JSON.stringify(v));
const m = (k: string) => k as MonthKey;
const state = stateFromWorld(W);

describe("closeBundle", () => {
  it("on stateFromWorld(exampleWorld) equals load-close.ts's reads on the seeded database", () => {
    const nov = closeBundle(state, { today, month: m("2026-11") });
    if (nov.kind !== "closed") throw new Error(nov.kind);
    expect(json(nov.close)).toEqual(fixture.summaries["2026-11"].close);
    expect(nov.lateChange).toBe(fixture.summaries["2026-11"].lateChange);
    expect(json(nov.transfers)).toEqual(
      fixture.allPendingTransfers.filter((t) => t.sourceMonth === "2026-11"),
    );
    expect(nov.latestClosed).toBe("2026-11");
    // A close from before D14: its split read from its transfer (D14).
    expect(nov.split).toEqual({ pot: 12640, nextMonth: 0 });
    expect(closeBundle(state, { today, month: m("2026-12") })).toEqual({
      kind: "notOver",
      month: "2026-12",
      text: "Décembre se termine le 4 janvier.",
    });
    expect(closeBundle(state, { today, month: m("2025-01") })).toEqual({
      kind: "notFound",
    });
  });

  it("novembre's close equation 12640; décembre's on 2027-01-06 77782 with Électricité and Provision assurance auto skipped", () => {
    const nov = closeBundle(state, { today, month: m("2026-11") });
    if (nov.kind !== "closed") throw new Error(nov.kind);
    expect(nov.close.snapshot.leftover).toBe(12640);

    const later = "2027-01-06" as IsoDate;
    const s = new TestStore(W, later);
    logAutomaticForTest(s, later);
    const dec = closeBundle(s.state, { today: later, month: m("2026-12") });
    if (dec.kind !== "open") throw new Error(dec.kind);
    expect(dec.preview.leftover).toBe(77782);
    expect(dec.preview.leftover).toBe(fixture.closePreview["2026-12"].leftover);
    expect(dec.preview.unresolved.map((d) => d.lineId).sort()).toEqual(
      [X.lines.electricite, X.lines.provision].sort(),
    );
    expect(dec).toMatchObject({
      firstMonth: false,
      lastPotId: X.pots.voyage,
      defaultAccountId: X.accounts.compteCourant,
    });
    // The month's overrides, as listMonthOverrides answers them.
    expect(json(dec.overrides)).toEqual(fixture.monthOverrides["2026-12"]);
  });
});
