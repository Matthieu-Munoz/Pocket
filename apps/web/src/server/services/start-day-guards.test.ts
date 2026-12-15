// Settings' start day on the seed (Phase 6 plan, Task A3; the guards Phase 5
// asked for): changed on 10 décembre 2026 from 5 to 1, décembre keeps
// 5 déc. → 4 janv., janvier 2027 runs 5 → 31 janvier, février starts on the
// 1st; the first rule (the first month, juillet 2026), `closeFirst`,
// `monthToClose` and the closed months' dates don't move; a second change in
// the same month replaces the pending rule.
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { type IsoDate, type MonthKey, monthToClose } from "@pocket/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { insertBaselineWorld } from "./baseline.fixture";
import { getClosePreview, reopenMonth } from "./close";
import { listMonths } from "./months";
import { listRules, setStartDay } from "./settings";

const today = "2026-12-10" as IsoDate;
const JUL = "2026-07" as MonthKey;

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});
beforeEach(async () => {
  await insertBaselineWorld(t.db);
});

/** Each month's dates and status, from the first month to 12 after today's. */
async function months() {
  return (await listMonths(t.db, today)).months.map((m) => ({
    month: m.month,
    start: m.range.start,
    end: m.range.end,
    status: m.status,
  }));
}

/** Read in janvier, when décembre can be closed: what to close first. */
async function closeGuards() {
  const inJanuary = "2027-01-10" as IsoDate;
  const preview = await getClosePreview(t.db, "2026-12" as MonthKey, inJanuary);
  const closes = (await listMonths(t.db, inJanuary)).months
    .filter((m) => m.status === "closed")
    .map((m) => ({ month: m.month, reopenedAt: null }));
  return {
    closeFirst: preview.closeFirst,
    monthToClose: monthToClose(
      closes,
      { rules: await listRules(t.db), accounts: [] },
      inJanuary,
    ),
  };
}

describe("the start day changed to 1 on 10 décembre", () => {
  it("décembre keeps 5 déc. → 4 janv.; janvier 5 → 31 janv.; février from the 1st", async () => {
    const rules = await setStartDay(t.db, 1, today);
    expect(rules).toEqual([
      { fromMonth: JUL, startDay: 5 },
      { fromMonth: "2027-02", startDay: 1 },
    ]);
    const after = await months();
    expect(after.find((m) => m.month === "2026-12")).toMatchObject({
      start: "2026-12-05",
      end: "2027-01-04",
    });
    expect(after.find((m) => m.month === "2027-01")).toMatchObject({
      start: "2027-01-05",
      end: "2027-01-31",
    });
    expect(after.find((m) => m.month === "2027-02")).toMatchObject({
      start: "2027-02-01",
      end: "2027-02-28",
    });
  });

  it("the first rule, the first month and the closed months' dates don't move", async () => {
    const before = await months();
    await setStartDay(t.db, 1, today);
    const after = await months();
    expect((await listRules(t.db))[0]).toEqual({
      fromMonth: JUL,
      startDay: 5,
    });
    expect(after[0]?.month).toBe(JUL);
    const closed = (list: typeof before) =>
      list.filter((m) => m.status === "closed");
    expect(closed(before).map((m) => m.month)).toEqual([
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
    ]);
    expect(closed(after)).toEqual(closed(before));
    // Every month up to janvier keeps its dates.
    const upToDecembre = (list: typeof before) =>
      list.filter((m) => m.month <= "2026-12");
    expect(upToDecembre(after)).toEqual(upToDecembre(before));
  });

  it("closeFirst and monthToClose stay as they were (novembre reopened)", async () => {
    await reopenMonth(t.db, "2026-11" as MonthKey, today);
    const before = await closeGuards();
    expect(before).toEqual({
      closeFirst: "2026-11",
      monthToClose: "2026-11",
    });
    await setStartDay(t.db, 1, today);
    expect(await closeGuards()).toEqual(before);
  });

  it("a second change in the same month replaces the pending rule", async () => {
    await setStartDay(t.db, 1, today);
    const rules = await setStartDay(t.db, 10, "2026-12-20" as IsoDate);
    expect(rules).toEqual([
      { fromMonth: JUL, startDay: 5 },
      { fromMonth: "2027-02", startDay: 10 },
    ]);
    expect((await months()).find((m) => m.month === "2027-01")).toMatchObject({
      start: "2027-01-05",
      end: "2027-02-09",
    });
  });

  it("changed back to 5 before it applies: only the first rule is left", async () => {
    await setStartDay(t.db, 1, today);
    const rules = await setStartDay(t.db, 5, today);
    expect(rules).toEqual([{ fromMonth: JUL, startDay: 5 }]);
  });
});
