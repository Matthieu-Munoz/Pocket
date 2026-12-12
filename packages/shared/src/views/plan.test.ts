// planBundle on the example world: load-plan.ts's reads (fixtures/services.json),
// `carried` passed on, and the figures Plan builds from it.
import { describe, expect, it } from "vitest";
import type { IsoDate, MonthKey } from "../domain/primitives";
import { planFor, planSummary } from "../engine/schedule";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { stateFromWorld } from "../fixtures/state-from-world";
import { planBands } from "../ui/plan-bands";
import fixture from "./fixtures/services.json";
import { planBundle } from "./plan";
import { setupBundle } from "./setup";

const today = fixture.today as IsoDate;
const DEC = "2026-12" as MonthKey;
const json = <T>(v: T): unknown => JSON.parse(JSON.stringify(v));
const state = stateFromWorld(W);

describe("planBundle", () => {
  it("on stateFromWorld(exampleWorld) equals load-plan.ts's reads on the seeded database", () => {
    const b = planBundle(state, { today, month: DEC });
    expect(json(b.settings)).toEqual(fixture.settings.settings);
    expect(json(b.rules)).toEqual(fixture.settings.rules);
    expect(json(b.groups)).toEqual(fixture.groups);
    expect(json(b.archivedGroups)).toEqual(fixture.archivedGroups);
    expect(json(b.lines)).toEqual(fixture.lines.lines);
    expect(json(b.archivedLines)).toEqual(fixture.archivedLines.lines);
    expect(json(b.overrides)).toEqual([
      ...fixture.lines.overrides,
      ...fixture.archivedLines.overrides,
    ]);
    expect(json(b.accounts)).toEqual(fixture.accounts);
    expect(json(b.pots)).toEqual(fixture.pots);
    expect(json(b.instalmentTransactions)).toEqual(
      fixture.instalmentTransactions,
    );
    expect(json(b.carried)).toEqual(fixture.carriedInto["2026-12"]);
    expect(b).toMatchObject({
      hasRules: true,
      current: DEC,
      closedMonths: fixture.months.months
        .filter((m) => m.status === "closed")
        .map((m) => m.month),
      close: null,
      max: "2027-12",
    });
    const nov = planBundle(state, { today, month: "2026-11" as MonthKey });
    expect(nov.close?.month).toBe("2026-11");
    // Setup reads the same stored world.
    const setup = setupBundle(state, { today });
    expect(setup.setup).toEqual({ step: null, done: true });
    expect(setup.lines).toEqual(b.lines);
  });

  it("carried is passed: Cadeaux 150 € with 30 € carried from novembre", () => {
    const b = planBundle(state, { today, month: DEC });
    const row = planFor(DEC, b.ctx).find((p) => p.line.id === X.lines.cadeaux);
    expect(row).toMatchObject({ planned: 12000, carried: 3000 });
    const jan = planBundle(state, { today, month: "2027-01" as MonthKey });
    expect(jan.carried).toEqual([]);
    expect(
      planFor(jan.month, jan.ctx).find((p) => p.line.id === X.lines.cadeaux),
    ).toMatchObject({
      planned: 12000,
      carried: 0,
    });
  });

  it("fed to the plan builders: receipt 258000 / 202765 / 55235, bands 258000 / 118848 / 32917 / 51000", () => {
    const b = planBundle(state, { today, month: DEC });
    const planned = planFor(DEC, b.ctx);
    expect(planSummary(planned)).toMatchObject({
      income: 258000,
      expenses: 202765,
      margin: 55235,
    });
    const bands = planBands({
      groups: [...b.groups, ...b.archivedGroups],
      lines: [...b.lines, ...b.archivedLines],
      planned,
    });
    expect(bands.map((band) => [band.kind, band.subtotal])).toEqual([
      ["income", 258000],
      ["bill", 118848],
      ["savings", 32917],
      ["spending", 51000],
    ]);
  });
});
