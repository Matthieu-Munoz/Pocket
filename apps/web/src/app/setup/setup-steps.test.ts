import type { Group, IsoDate, MonthKey } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  finishLaterPatch,
  firstRunRedirect,
  initialGroupItems,
  nextStep,
  potsCheck,
  previousStep,
  SETUP_PHASE_STEPS,
  STEP_TITLES,
  setupSteps,
  skippedAnnouncement,
  skippedSteps,
  startDayPreview,
  stepLabel,
} from "./setup-steps";

const plain = (s: string) => s.replace(/[  ]/g, " ");

describe("setup steps (six; five on the budget month's first day)", () => {
  const rules = [{ fromMonth: "2026-01" as MonthKey, startDay: 5 }];

  it("orders the six steps and labels the progress", () => {
    expect(SETUP_PHASE_STEPS).toEqual([
      "start-day",
      "accounts",
      "pots",
      "groups",
      "lines",
      "already",
    ]);
    const steps = setupSteps("2026-12-10" as IsoDate, rules);
    expect(steps).toEqual(SETUP_PHASE_STEPS);
    expect(nextStep("start-day", steps)).toBe("accounts");
    expect(nextStep("lines", steps)).toBe("already");
    expect(nextStep("already", steps)).toBeNull();
    expect(previousStep("start-day", steps)).toBeNull();
    expect(previousStep("pots", steps)).toBe("accounts");
    expect(previousStep("already", steps)).toBe("lines");
    expect(stepLabel("groups", steps)).toBe("Étape 4 sur 6");
  });

  it("on the first day of the budget month, step 6 is skipped", () => {
    const steps = setupSteps("2026-12-05" as IsoDate, rules);
    expect(steps).not.toContain("already");
    expect(nextStep("lines", steps)).toBeNull();
    expect(stepLabel("lines", steps)).toBe("Étape 5 sur 5");
  });

  it("the day before is still the previous month's last day: six steps", () => {
    expect(setupSteps("2026-12-04" as IsoDate, rules)).toHaveLength(6);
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

describe("potsCheck (setup.md § Step 3, Data)", () => {
  it("names what is left unassigned", () => {
    const check = potsCheck(
      { name: "Livret A", balance: 620000 },
      [180000, 408000, 11668],
    );
    expect(plain(check.text)).toBe(
      "Livret A : 6 200,00 €, dont 203,32 € non attribués",
    );
    expect(check.over).toBe(false);
    // R1: a no-break space before the colon.
    expect(check.text.startsWith("Livret A\u00a0: ")).toBe(true);
  });

  it("says by how much the pots go over the balance", () => {
    const check = potsCheck(
      { name: "Livret A", balance: 620000 },
      [500000, 132000],
    );
    expect(plain(check.text)).toBe(
      "Les poches dépassent le solde du Livret A de 120 €.",
    );
    expect(check.over).toBe(true);
  });
});

describe("initialGroupItems (setup.md § Step 4)", () => {
  const group = (name: string, sortOrder: number, extra = {}) =>
    ({
      id: `g-${name}`,
      name,
      icon: "request_quote",
      color: "ardoise",
      sortOrder,
      archivedAt: null,
      createdAt: "2026-12-08T10:00:00.000Z",
      updatedAt: "2026-12-08T10:00:00.000Z",
      ...extra,
    }) as Group;

  it("checks the ten starters the first time, Prêts from step 2 eleventh", () => {
    const items = initialGroupItems([group("Prêts", 0)], []);
    expect(items.map((i) => i.look.name)).toEqual([
      "Logement",
      "Courses",
      "Transport",
      "Abonnements",
      "Sorties",
      "Santé",
      "Animaux",
      "Cadeaux",
      "Épargne",
      "Revenus",
      "Prêts",
    ]);
    expect(items.every((i) => i.checked)).toBe(true);
    expect(items[0]?.look).toEqual({
      name: "Logement",
      color: "ardoise",
      icon: "cottage",
    });
  });

  it("on a later visit keeps stored groups checked and the other starters unchecked", () => {
    const items = initialGroupItems(
      [group("Courses", 0, { color: "menthe" }), group("Voyage", 1)],
      [{ groupId: "g-Courses" }],
    );
    const courses = items.find((i) => i.look.name === "Courses");
    expect(courses?.checked).toBe(true);
    expect(courses?.existing?.id).toBe("g-Courses");
    expect(courses?.locked).toBe(true);
    expect(items.find((i) => i.look.name === "Logement")?.checked).toBe(false);
    expect(items.at(-1)?.look.name).toBe("Voyage");
    expect(items.at(-1)?.locked).toBe(false);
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

describe("skipped steps (pocket-components § Setup progress)", () => {
  const savings = { kind: "savings" as const };
  const current = { kind: "current" as const };
  it("Poches passed with a savings account and no pot is skipped", () => {
    expect(skippedSteps("groups", { accounts: [savings], pots: [] })).toEqual([
      "pots",
    ]);
    expect(skippedSteps("lines", { accounts: [savings], pots: [] })).toEqual([
      "pots",
    ]);
  });
  it("not before step 3 is behind, with a pot, or with no savings account", () => {
    expect(skippedSteps("pots", { accounts: [savings], pots: [] })).toEqual([]);
    expect(
      skippedSteps("groups", { accounts: [savings], pots: [{ id: "p" }] }),
    ).toEqual([]);
    expect(skippedSteps("lines", { accounts: [current], pots: [] })).toEqual(
      [],
    );
  });
  it("announces them by step name with a no-break space before the colon", () => {
    expect(skippedAnnouncement(["pots"])).toBe("Étape passée : Poches.");
    expect(skippedAnnouncement([])).toBe("");
  });
});
