// The setup state (plan Task A2).
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getSetupState, patchSetup } from "./setup";

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});
beforeEach(async () => {
  await t.db.execute(sql`delete from ${schema.settings}`);
});

describe("setup state", () => {
  it("starts at start-day", async () => {
    expect(await getSetupState(t.db)).toEqual({
      step: "start-day",
      doneAt: null,
    });
  });

  it("moves to a step, then finishes", async () => {
    expect(await patchSetup(t.db, { step: "pots" })).toEqual({
      step: "pots",
      doneAt: null,
    });
    expect(await getSetupState(t.db)).toEqual({ step: "pots", doneAt: null });

    const before = Date.now();
    const done = await patchSetup(t.db, { done: true });
    expect(done.step).toBeNull();
    expect(done.doneAt).toEqual(expect.any(String));
    expect(Date.parse(done.doneAt ?? "")).toBeGreaterThanOrEqual(before - 1000);
    expect(await getSetupState(t.db)).toEqual(done);
  });

  it("once done, finishing again keeps the first date and a step is ignored", async () => {
    const done = await patchSetup(t.db, { done: true });
    expect(await patchSetup(t.db, { done: true })).toEqual(done);
    expect(await patchSetup(t.db, { step: "accounts" })).toEqual(done);
  });

  it("done wins over a step in the same patch", async () => {
    const res = await patchSetup(t.db, { step: "lines", done: true });
    expect(res.step).toBeNull();
    expect(res.doneAt).not.toBeNull();
  });
});
