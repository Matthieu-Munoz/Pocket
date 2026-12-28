import type {
  IsoDate,
  MonthKey,
  MonthStartRule,
  Settings,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  closeTarget,
  launchTarget,
  resumeTarget,
  rulesForSetup,
  SETUP_DONE_TARGET,
  setupStateOf,
  stepGuard,
} from "./route";
import { SETUP_PHASE_STEPS } from "./steps";

const m = (key: string) => key as MonthKey;
const settings = (
  setupStep: Settings["setupStep"],
  setupDoneAt: string | null = null,
): Pick<Settings, "setupStep" | "setupDoneAt"> => ({
  setupStep,
  setupDoneAt,
});

const rules: MonthStartRule[] = [{ fromMonth: m("2026-12"), startDay: 5 }];

describe("launchTarget (a launch opens the tour, then setup, until step 1 is saved)", () => {
  const seen = { tour: true };
  const unseen = { tour: false };

  it("opens the tour on a phone that hasn't seen it, setup after", () => {
    expect(launchTarget(settings("start-day"), unseen)).toBe("/tour");
    expect(launchTarget(settings("start-day"), seen)).toBe("/setup/start-day");
  });

  it("opens neither once step 1 is saved, left for later or finished", () => {
    for (const record of [seen, unseen]) {
      expect(launchTarget(settings("lines"), record)).toBeNull();
      expect(launchTarget(settings("accounts"), record)).toBeNull();
      expect(launchTarget(settings(null), record)).toBeNull();
      expect(
        launchTarget(settings(null, "2026-12-10T10:00:00.000Z"), record),
      ).toBeNull();
    }
  });
});

describe("stepGuard", () => {
  const six = SETUP_PHASE_STEPS;

  it("shows a step setup runs today", () => {
    expect(stepGuard("pots", setupStateOf(settings("pots")), six)).toEqual({
      show: "pots",
    });
  });

  it("lets a done step be revisited (back) and a later one opened", () => {
    expect(
      stepGuard("start-day", setupStateOf(settings("lines")), six),
    ).toEqual({ show: "start-day" });
  });

  it("shows step 6 every day of the month", () => {
    expect(
      stepGuard("already", setupStateOf(settings("already")), six),
    ).toEqual({ show: "already" });
  });

  it("redirects an unknown step to the resume step, step 1 when none is stored", () => {
    expect(stepGuard("nope", setupStateOf(settings("groups")), six)).toEqual({
      redirect: "/setup/groups",
    });
    expect(stepGuard(undefined, setupStateOf(settings(null)), six)).toEqual({
      redirect: "/setup/start-day",
    });
  });

  it("never shows setup again once finished", () => {
    expect(
      stepGuard(
        "lines",
        setupStateOf(settings(null, "2026-12-10T10:00:00.000Z")),
        six,
      ),
    ).toEqual({ redirect: SETUP_DONE_TARGET });
  });
});

describe("stepGuard for a restart (owner round 4)", () => {
  const done = setupStateOf(settings(null, "2026-12-07T10:00:00.000Z"));
  it("opens the last step again while the month can restart", () => {
    expect(stepGuard("already", done, SETUP_PHASE_STEPS, true)).toEqual({
      show: "already",
    });
  });
  it("no other step, and none once it can't: a restart came from elsewhere", () => {
    expect(stepGuard("lines", done, SETUP_PHASE_STEPS, true)).toEqual({
      redirect: SETUP_DONE_TARGET,
    });
    expect(stepGuard("already", done, SETUP_PHASE_STEPS, false)).toEqual({
      redirect: SETUP_DONE_TARGET,
    });
  });
});

describe("rulesForSetup", () => {
  it("keeps stored rules", () => {
    expect(rulesForSetup(rules, "2026-12-10" as IsoDate)).toBe(rules);
  });

  it("before step 1 is saved, plans with the 5th step 1 offers", () => {
    expect(rulesForSetup([], "2026-12-10" as IsoDate)).toEqual([
      { fromMonth: m("2026-11"), startDay: 5 },
    ]);
  });
});

describe("resumeTarget (Plan's _Reprendre les premiers pas_)", () => {
  const six = SETUP_PHASE_STEPS;
  it("the stored step, step 1 once left for later", () => {
    expect(resumeTarget(setupStateOf(settings("groups")), six)).toBe(
      "/setup/groups",
    );
    expect(resumeTarget(setupStateOf(settings(null)), six)).toBe(
      "/setup/start-day",
    );
  });
  it("nothing once setup is done", () => {
    expect(
      resumeTarget(
        setupStateOf(settings(null, "2026-12-10T10:00:00.000Z")),
        six,
      ),
    ).toBeNull();
  });
});

describe("closeTarget (close leaves setup)", () => {
  it("before step 1 is saved: marks setup as left for later", () => {
    expect(closeTarget(setupStateOf(settings("start-day")))).toEqual({
      patch: { step: null },
      to: "/",
    });
  });

  it("further on: keeps the stored step", () => {
    expect(closeTarget(setupStateOf(settings("pots")))).toEqual({
      patch: null,
      to: "/",
    });
  });
});
