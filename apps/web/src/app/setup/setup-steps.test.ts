import type { IsoDate } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { firstRunRedirect } from "./first-run";
import {
  finishLaterPatch,
  nextStep,
  previousStep,
  STEP_HELP,
  STEP_TITLES,
  startDayPreview,
} from "./setup-steps";

describe("setup steps: four (onboarding design § Setup)", () => {
  it("orders them, whatever step an older app stored", () => {
    expect(nextStep("start-day")).toBe("accounts");
    expect(nextStep("accounts")).toBe("lines");
    expect(nextStep("lines")).toBe("already");
    expect(nextStep("already")).toBeNull();
    expect(previousStep("start-day")).toBeNull();
    expect(previousStep("lines")).toBe("accounts");
    expect(previousStep("already")).toBe("lines");
  });

  it("the last one is _Ce qui reste à venir ce mois-ci_", () => {
    expect(STEP_TITLES.already).toBe("Ce qui reste à venir ce mois-ci");
  });

  it("each says one sentence", () => {
    expect(STEP_HELP).toEqual({
      "start-day": "Le jour où ta paie arrive, en général.",
      accounts: "Le solde affiché par ta banque maintenant.",
      lines: "Touche ce qui revient chaque mois. Un montant suffit.",
    });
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

describe("entering and leaving setup (setup.md § Entry points)", () => {
  const done = "2026-12-08T10:00:00.000Z";

  it("a fresh account (settings start at step 1) opens Premiers pas", () => {
    expect(firstRunRedirect({ step: "start-day", doneAt: null })).toBe(
      "/setup/start-day",
    );
  });

  it("not once step 1 is done, setup was left for later, or finished", () => {
    expect(firstRunRedirect({ step: "accounts", doneAt: null })).toBeNull();
    expect(firstRunRedirect({ step: null, doneAt: null })).toBeNull();
    expect(firstRunRedirect({ step: null, doneAt: done })).toBeNull();
  });

  it("_Terminer plus tard_ on step 1 marks setup as left for later", () => {
    expect(finishLaterPatch({ step: "start-day", doneAt: null })).toEqual({
      step: null,
    });
    // Further on, the stored step is where Plan resumes.
    expect(finishLaterPatch({ step: "pots", doneAt: null })).toBeNull();
    expect(finishLaterPatch({ step: null, doneAt: null })).toBeNull();
    expect(finishLaterPatch({ step: null, doneAt: done })).toBeNull();
  });
});
