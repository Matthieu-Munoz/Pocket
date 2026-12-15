// Where a notification's tap lands (patterns.md § Tapping a notification).
import type {
  IsoDate,
  MonthKey,
  MonthStartRule,
  Settings,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  linkContext,
  notificationLinkOf,
  reminderLinkOf,
  reminderPath,
} from "./links";
import { REMINDER_LINKS } from "./scheduler";

const m = (s: string) => s as MonthKey;
const DONE = { setupStep: "already", setupDoneAt: "2026-07-05T10:00:00Z" };

describe("the links", () => {
  it("each notification's link is recognised", () => {
    expect(notificationLinkOf(REMINDER_LINKS.daily)).toBe("ajouter");
    expect(notificationLinkOf(REMINDER_LINKS.weekly)).toBe("point");
    expect(notificationLinkOf(REMINDER_LINKS.close)).toBe("cloture");
    expect(notificationLinkOf("pocket://autre")).toBeNull();
    expect(reminderLinkOf("pocket://ajouter")).toBeNull();
    expect(reminderLinkOf("pocket://POINT?x=1")).toBe("point");
  });

  it("the tap on the daily one lands on Add", () => {
    const ctx = { settings: DONE as Settings, monthToClose: null };
    expect(reminderPath("ajouter", ctx)).toBe("/add");
  });

  it("setup not finished: setup, from the step it stopped at", () => {
    const ctx = {
      settings: { setupStep: null, setupDoneAt: null },
      monthToClose: null,
    };
    expect(reminderPath("ajouter", ctx)).toBe("/setup/start-day");
  });

  it("the month to close: the earliest past month without a live close", () => {
    const rules: MonthStartRule[] = [{ fromMonth: m("2026-07"), startDay: 5 }];
    const data = {
      settings: DONE as Settings,
      rules,
      accounts: [],
      closes: [
        { month: m("2026-07"), reopenedAt: null },
        { month: m("2026-08"), reopenedAt: null },
        { month: m("2026-09"), reopenedAt: null },
        { month: m("2026-10"), reopenedAt: "2026-11-20T10:00:00Z" },
        { month: m("2026-11"), reopenedAt: null },
      ],
    } as Parameters<typeof linkContext>[0];
    const ctx = linkContext(data, "2026-12-13" as IsoDate);
    expect(ctx.monthToClose).toBe("2026-10");
    expect(reminderPath("cloture", ctx)).toBe("/close/2026-10");
    expect(linkContext(null, "2026-12-13" as IsoDate)).toEqual({
      settings: null,
      monthToClose: null,
    });
  });
});
