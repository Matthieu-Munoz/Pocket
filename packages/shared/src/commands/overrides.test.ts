// lineOverride.put and lineOverride.delete on the example world. The
// natural-key cases (one record per line and month, two devices' puts
// merging, 404s) are in lines.test.ts's "overrides".
import { describe, expect, it } from "vitest";
import { VALIDATION_MESSAGES } from "../api/errors";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { idFor } from "../local/ids";
import { TestStore } from "../views/testing";

const DEC = "2026-12" as MonthKey;
const today = "2026-12-10" as IsoDate;

describe("lineOverride.put", () => {
  it("a negative amount only on a weekly line (a week taken off): 400 elsewhere", () => {
    const s = new TestStore(W, today);
    expect(
      s.run({
        type: "lineOverride.put",
        lineId: X.lines.loyer,
        month: DEC,
        body: { amount: -100 },
      }),
    ).toMatchObject({
      error: "invalid",
      message: VALIDATION_MESSAGES.negativeOverride,
    });
    s.ok({ type: "line.patch", id: X.lines.courses, body: { weekDay: 3 } });
    expect(
      s.ok({
        type: "lineOverride.put",
        lineId: X.lines.courses,
        month: DEC,
        body: { amount: -2000 },
      }),
    ).toMatchObject({
      id: idFor("lineOverride", [X.lines.courses, DEC]),
      amount: -2000,
    });
  });

  it("an existing override keeps its record id, natural key or not", () => {
    const s = new TestStore(W, today);
    // A legacy override, imported with the server's random id.
    const stored = {
      id: "0193a5b2-7c00-7000-8000-0000000d0f01" as Id,
      lineId: X.lines.sorties,
      month: DEC,
      amount: 9000,
      createdAt: "2026-12-01T10:00:00.000Z",
      updatedAt: "2026-12-01T10:00:00.000Z",
    };
    s.put("lineOverride", stored);
    const again = s.ok({
      type: "lineOverride.put",
      lineId: stored.lineId,
      month: stored.month,
      body: { amount: stored.amount + 100 },
    });
    expect(again.id).toBe(stored.id);
  });
});
