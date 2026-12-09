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

describe("launchTarget (Launch opens setup only at the start-day step)", () => {
  it("opens step 1 while step 1 hasn't been saved", () => {
    expect(launchTarget(settings("start-day"))).toBe("/setup/start-day");
  });

  it("doesn't open an unfinished setup further on (resumed from Plan or Home)", () => {
    expect(launchTarget(settings("lines"))).toBeNull();
    expect(launchTarget(settings("accounts"))).toBeNull();
  });

  it("doesn't open setup once left for later or finished", () => {
    expect(launchTarget(settings(null))).toBeNull();
    expect(launchTarget(settings(null, "2026-12-10T10:00:00.000Z"))).toBeNull();
  });
});

describe("stepGuard", () => {
  const six = SETUP_PHASE_STEPS;
  const five = SETUP_PHASE_STEPS.filter((s) => s !== "already");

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

  it("redirects a step not in today's steps to the resume step", () => {
    // Step 6 on the budget month's first day: five steps, step 5 resumes.
    expect(
      stepGuard("already", setupStateOf(settings("already")), five),
    ).toEqual({ redirect: "/setup/lines" });
    expect(stepGuard("already", setupStateOf(settings("pots")), five)).toEqual({
      redirect: "/setup/pots",
    });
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
      to: "/plan",
    });
  });

  it("further on: keeps the stored step", () => {
    expect(closeTarget(setupStateOf(settings("pots")))).toEqual({
      patch: null,
      to: "/plan",
    });
  });
});
