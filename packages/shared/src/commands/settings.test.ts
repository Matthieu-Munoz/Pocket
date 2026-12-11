// Ported from the service's settings.test.ts (and patchSettings' cases of
// pots-and-accounts.test.ts): settings on a LocalState.
import { describe, expect, it } from "vitest";
import { ERROR_MESSAGES } from "../api/errors";
import type { IsoDate } from "../domain/primitives";
import { DEFAULT_REMINDERS } from "../domain/settings";
import { exampleWorld, exampleIds as X } from "../fixtures/example-world";
import { idFor } from "../local/ids";
import { TestStore } from "../views/testing";

const TODAY = "2026-12-10" as IsoDate;

describe("settings.patch", () => {
  it("on an empty store: writes the singleton (setup at start-day, default reminders) with the patch", () => {
    const s = new TestStore(null, TODAY);
    const res = s.ok({
      type: "settings.patch",
      body: { reminders: { dailyEnabled: false } },
    });
    expect(res.settings).toMatchObject({
      id: idFor("settings", []),
      setupStep: "start-day",
      setupDoneAt: null,
      defaultAccountId: null,
      reminders: { ...DEFAULT_REMINDERS, dailyEnabled: false },
    });
    expect(res.rules).toEqual([]);
    expect(s.all("settings")).toEqual([res.settings]);
  });

  it("merges a partial reminders patch into the stored reminders", () => {
    const s = new TestStore(null, TODAY);
    s.ok({
      type: "settings.patch",
      body: { reminders: { dailyEnabled: false } },
    });
    const again = s.ok({
      type: "settings.patch",
      body: { reminders: { weeklyDay: 1 } },
    });
    expect(again.settings.reminders).toEqual({
      ...DEFAULT_REMINDERS,
      dailyEnabled: false,
      weeklyDay: 1,
    });
    expect(s.all("settings")).toHaveLength(1);
  });

  it("an unknown default account: 404, nothing written", () => {
    const s = new TestStore(null, TODAY);
    expect(
      s.run({
        type: "settings.patch",
        body: { defaultAccountId: "01900000-0000-7000-8000-000000000000" },
      }),
    ).toEqual({ error: "not_found", message: ERROR_MESSAGES.not_found });
    expect(s.all("settings")).toEqual([]);
  });

  it("an invalid patch: 400 invalid", () => {
    const s = new TestStore(null, TODAY);
    expect(
      s.run({
        type: "settings.patch",
        body: { reminders: { dailyTime: "25:00" } },
      }),
    ).toMatchObject({ error: "invalid" });
  });

  it("a loan as the default account: 400 (pots-and-accounts)", () => {
    const s = new TestStore(exampleWorld, TODAY);
    expect(
      s.run({
        type: "settings.patch",
        body: { defaultAccountId: X.accounts.pretAuto },
      }),
    ).toEqual({ error: "invalid", message: ERROR_MESSAGES.invalid });
  });

  it("another account as the default, with the rules; an empty patch writes nothing", () => {
    const s = new TestStore(exampleWorld, TODAY);
    const res = s.ok({
      type: "settings.patch",
      body: { defaultAccountId: X.accounts.especes },
    });
    expect(res.settings.defaultAccountId).toBe(X.accounts.especes);
    expect(res.rules).toEqual(exampleWorld.rules);
    expect(s.run({ type: "settings.patch", body: {} })).toMatchObject({
      writes: [],
    });
  });
});
