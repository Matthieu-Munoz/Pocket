import type { Group, IsoDate } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  finishLaterPatch,
  initialGroupItems,
  launchRedirect,
  nextStep,
  parseStep,
  potsCheck,
  previousStep,
  resumeGroupItems,
  resumeStep,
  SETUP_PHASE_STEPS,
  STEP_NAMES,
  STEP_TITLES,
  skippedAnnouncement,
  skippedSteps,
  startDayPreview,
  stepLabel,
} from "./steps";

const plain = (s: string) => s.replace(/[  ]/g, " ");

describe("setup steps (always six, the month's first day included)", () => {
  it("orders the six steps and labels the progress", () => {
    expect(SETUP_PHASE_STEPS).toEqual([
      "start-day",
      "accounts",
      "pots",
      "groups",
      "lines",
      "already",
    ]);
    const steps = SETUP_PHASE_STEPS;
    expect(nextStep("start-day", steps)).toBe("accounts");
    expect(nextStep("lines", steps)).toBe("already");
    expect(nextStep("already", steps)).toBeNull();
    expect(previousStep("start-day", steps)).toBeNull();
    expect(previousStep("pots", steps)).toBe("accounts");
    expect(previousStep("already", steps)).toBe("lines");
    expect(stepLabel("groups", steps)).toBe("Étape 4 sur 6");
  });

  it("names step 6 after what is still to come (owner round 4)", () => {
    expect(STEP_TITLES.already).toBe("Ce qui reste à venir ce mois-ci");
    expect(STEP_NAMES.already).toBe("À venir");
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
      "Livret A : 6 200,00 €, dont 203,32 € sans poche",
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
      icon: "account_balance",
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
      [{ groupId: "g-Courses" }, { groupId: "g-Courses" }],
    );
    const courses = items.find((i) => i.look.name === "Courses");
    expect(courses?.checked).toBe(true);
    expect(courses?.existing?.id).toBe("g-Courses");
    expect(courses?.usedBy).toBe(2);
    expect(items.find((i) => i.look.name === "Logement")?.checked).toBe(false);
    expect(items.at(-1)?.look.name).toBe("Voyage");
    expect(items.at(-1)?.usedBy).toBe(0);
  });

  // SY-39: Back, then back on the step.
  describe("edits kept while in setup", () => {
    const courses = group("Courses", 0);
    const edited = initialGroupItems([courses], []).map((i) =>
      i.look.name === "Santé"
        ? { ...i, checked: true, look: { ...i.look, name: "Forme" } }
        : i.look.name === "Courses"
          ? { ...i, checked: false }
          : i,
    );
    const byName = (items: ReturnType<typeof initialGroupItems>, n: string) =>
      items.find((i) => i.look.name === n);

    it("keeps the ticks and the names", () => {
      const items = resumeGroupItems(edited, [courses], []);
      expect(byName(items, "Forme")?.checked).toBe(true);
      expect(byName(items, "Courses")?.checked).toBe(false);
    });

    it("a group that got a line since is ticked again, and locked", () => {
      const items = resumeGroupItems(
        edited,
        [courses],
        [{ groupId: courses.id }],
      );
      expect(byName(items, "Courses")).toMatchObject({
        checked: true,
        usedBy: 1,
      });
    });

    it("adds a group made since (Prêts, with a loan at step 2)", () => {
      const items = resumeGroupItems(edited, [courses, group("Prêts", 1)], []);
      expect(items.at(-1)).toMatchObject({ checked: true, id: "g-Prêts" });
      expect(items).toHaveLength(edited.length + 1);
    });

    it("a stored group gone since: its unticked box stays, unstored", () => {
      const items = resumeGroupItems(edited, [], []);
      expect(byName(items, "Courses")).toMatchObject({
        checked: false,
        id: null,
        existing: null,
      });
      const kept = edited.map((i) => ({ ...i, checked: true }));
      expect(byName(resumeGroupItems(kept, [], []), "Courses")).toBe(undefined);
    });
  });
});

describe("entering and leaving setup (setup.md § Entry points; Phase 3 Task P1)", () => {
  const done = "2026-12-08T10:00:00.000Z";
  const six = SETUP_PHASE_STEPS;

  it("resumes from the stored step", () => {
    expect(resumeStep({ step: "pots", doneAt: null }, six)).toBe("pots");
    expect(resumeStep({ step: "already", doneAt: null }, six)).toBe("already");
  });

  it("left for later before step 1 was saved: from step 1", () => {
    expect(resumeStep({ step: null, doneAt: null }, six)).toBe("start-day");
  });

  it("nothing to resume once finished", () => {
    expect(resumeStep({ step: null, doneAt: done }, six)).toBeNull();
  });

  it("opens setup on launch only before step 1 is saved (setup.md § Entry points)", () => {
    expect(launchRedirect({ step: "start-day", doneAt: null })).toBe(
      "/setup/start-day",
    );
  });

  it("a setup left halfway is resumed from Home or Plan, not on launch", () => {
    // ✕ on step 4 after steps 1–3: the app opens Home, which offers
    // _Reprendre les premiers pas_ (resumeStep gives the step).
    expect(launchRedirect({ step: "groups", doneAt: null })).toBeNull();
    expect(launchRedirect({ step: "already", doneAt: null })).toBeNull();
    expect(resumeStep({ step: "groups", doneAt: null }, six)).toBe("groups");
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
    expect(finishLaterPatch({ step: "pots", doneAt: null })).toBeNull();
    expect(finishLaterPatch({ step: null, doneAt: null })).toBeNull();
    expect(finishLaterPatch({ step: null, doneAt: done })).toBeNull();
  });

  it("reads a route's step, and refuses an unknown one", () => {
    expect(parseStep("lines")).toBe("lines");
    expect(parseStep("nope")).toBeNull();
    expect(parseStep(undefined)).toBeNull();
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
