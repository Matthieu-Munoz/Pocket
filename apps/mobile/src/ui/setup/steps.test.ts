import type { IsoDate } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  finishLaterPatch,
  launchRedirect,
  nextStep,
  parseStep,
  previousStep,
  resumeStep,
  SETUP_PHASE_STEPS,
  STEP_HELP,
  STEP_TITLES,
  startDayPreview,
} from "./steps";

describe("setup steps (always four, the month's first day included)", () => {
  it("orders the four steps", () => {
    expect(SETUP_PHASE_STEPS).toEqual([
      "start-day",
      "accounts",
      "lines",
      "already",
    ]);
    expect(nextStep("start-day")).toBe("accounts");
    expect(nextStep("accounts")).toBe("lines");
    expect(nextStep("already")).toBeNull();
    expect(previousStep("start-day")).toBeNull();
    expect(previousStep("lines")).toBe("accounts");
    expect(previousStep("already")).toBe("lines");
  });

  it("names the last step after what is still to come (owner round 4)", () => {
    expect(STEP_TITLES.already).toBe("Ce qui reste à venir ce mois-ci");
  });

  it("steps 2 and 3 say one short sentence (09-content § Setup)", () => {
    expect(STEP_HELP.accounts).toBe(
      "Le solde affiché par ta banque maintenant.",
    );
    expect(STEP_HELP.lines).toBe(
      "Touche ce qui revient chaque mois. Un montant suffit.",
    );
  });
});

describe("STEP_TITLES (R1 French spacing)", () => {
  it("a narrow no-break space before the question mark", () => {
    expect(STEP_TITLES["start-day"]).toBe("Quand commence ton mois\u202f?");
  });
});

describe("startDayPreview (setup.md § Step 1)", () => {
  const today = "2026-12-10" as IsoDate;

  it("the 5th: décembre runs from 5 décembre to 4 janvier", () => {
    expect(startDayPreview(today, 5)).toEqual({
      sentence: "Ton mois de décembre ira du 5 décembre au 4 janvier.",
      february: null,
    });
  });

  it("the 1st", () => {
    expect(startDayPreview(today, 1).sentence).toBe(
      "Ton mois de décembre ira du 1er décembre au 31 décembre.",
    );
  });

  it("elides _de_ before a vowel: _Ton mois d’août_", () => {
    expect(startDayPreview("2026-08-10" as IsoDate, 5).sentence).toBe(
      "Ton mois d’août ira du 5 août au 4 septembre.",
    );
  });

  it("the 31st: today falls in novembre's month; février starts on the 28th", () => {
    expect(startDayPreview(today, 31)).toEqual({
      sentence: "Ton mois de novembre ira du 30 novembre au 30 décembre.",
      february: "En février, ton mois commencera le 28.",
    });
  });
});

describe("entering and leaving setup (setup.md § Entry points; Phase 3 Task P1)", () => {
  const done = "2026-12-08T10:00:00.000Z";
  const steps = SETUP_PHASE_STEPS;

  it("resumes from the stored step", () => {
    expect(resumeStep({ step: "accounts", doneAt: null }, steps)).toBe(
      "accounts",
    );
    expect(resumeStep({ step: "already", doneAt: null }, steps)).toBe(
      "already",
    );
  });

  it("one stopped at an old step, Poches or Groupes, goes on at the plan", () => {
    for (const step of ["pots", "groups"] as const) {
      expect(resumeStep({ step, doneAt: null }, steps)).toBe("lines");
      expect(parseStep(step)).toBe("lines");
    }
  });

  it("left for later before step 1 was saved: from step 1", () => {
    expect(resumeStep({ step: null, doneAt: null }, steps)).toBe("start-day");
  });

  it("nothing to resume once finished", () => {
    expect(resumeStep({ step: null, doneAt: done }, steps)).toBeNull();
  });

  it("opens setup on launch only before step 1 is saved (setup.md § Entry points)", () => {
    expect(launchRedirect({ step: "start-day", doneAt: null })).toBe(
      "/setup/start-day",
    );
  });

  it("a setup left halfway is resumed from Home or Plan, not on launch", () => {
    // ✕ on step 3 after steps 1 and 2: the app opens Home, which offers
    // _Reprendre les premiers pas_ (resumeStep gives the step).
    expect(launchRedirect({ step: "lines", doneAt: null })).toBeNull();
    expect(launchRedirect({ step: "already", doneAt: null })).toBeNull();
    expect(resumeStep({ step: "lines", doneAt: null }, steps)).toBe("lines");
  });

  it("not once setup was left for later on step 1, or finished", () => {
    expect(launchRedirect({ step: null, doneAt: null })).toBeNull();
    expect(launchRedirect({ step: null, doneAt: done })).toBeNull();
    expect(launchRedirect({ step: "start-day", doneAt: done })).toBeNull();
  });

  it("closing on step 1 marks setup as left for later", () => {
    expect(finishLaterPatch({ step: "start-day", doneAt: null })).toEqual({
      step: null,
    });
    // Further on, the stored step is where setup resumes.
    expect(finishLaterPatch({ step: "accounts", doneAt: null })).toBeNull();
    expect(finishLaterPatch({ step: null, doneAt: null })).toBeNull();
    expect(finishLaterPatch({ step: null, doneAt: done })).toBeNull();
  });

  it("reads a route's step, and refuses an unknown one", () => {
    expect(parseStep("lines")).toBe("lines");
    expect(parseStep("nope")).toBeNull();
    expect(parseStep(undefined)).toBeNull();
  });
});
