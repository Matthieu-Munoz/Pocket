import type { Group, IsoDate } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { firstRunRedirect } from "./first-run";
import {
  finishLaterPatch,
  initialGroupItems,
  nextStep,
  potsCheck,
  previousStep,
  resumeGroupItems,
  SETUP_PHASE_STEPS,
  STEP_HELP,
  STEP_TITLES,
  skippedAnnouncement,
  skippedSteps,
  startDayPreview,
  stepLabel,
  stepRedirect,
  usedByLines,
} from "./setup-steps";

const plain = (s: string) => s.replace(/[  ]/g, " ");

describe("setup steps: always six (design §1.3)", () => {
  it("orders them and labels the progress", () => {
    expect(SETUP_PHASE_STEPS).toEqual([
      "start-day",
      "accounts",
      "pots",
      "groups",
      "lines",
      "already",
    ]);
    expect(nextStep("start-day")).toBe("accounts");
    expect(nextStep("lines")).toBe("already");
    expect(nextStep("already")).toBeNull();
    expect(previousStep("start-day")).toBeNull();
    expect(previousStep("pots")).toBe("accounts");
    expect(previousStep("already")).toBe("lines");
    expect(stepLabel("groups")).toBe("Étape 4 sur 6");
  });

  it("the last one is _Ce qui reste à venir ce mois-ci_", () => {
    expect(STEP_TITLES.already).toBe("Ce qui reste à venir ce mois-ci");
  });

  it("the accounts and the lines say nothing before today is needed", () => {
    expect(STEP_HELP.accounts).toBe(
      "Le solde affiché par ta banque maintenant. Rien à noter de ce qui s’est passé avant.",
    );
    expect(STEP_HELP.lines).toBe(
      "Ce que tu prévois pour un mois complet\u00a0: paie, loyer, courses… Rien à noter de ce qui s’est passé avant aujourd’hui.",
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
      [{ groupId: "g-Courses" }],
    );
    const courses = items.find((i) => i.look.name === "Courses");
    expect(courses?.checked).toBe(true);
    expect(courses?.existing?.id).toBe("g-Courses");
    expect(courses?.usedBy).toBe(1);
    expect(items.find((i) => i.look.name === "Logement")?.checked).toBe(false);
    expect(items.at(-1)?.look.name).toBe("Voyage");
    expect(items.at(-1)?.usedBy).toBe(0);
  });

  it("says how many lines hold a group (setup.md § Step 4)", () => {
    expect(usedByLines(1)).toBe("Utilisé par 1 ligne");
    expect(usedByLines(2)).toBe("Utilisé par 2 lignes");
  });

  // SY-39: Retour, then back on the step.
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

// WP-12: step 5 with no group (a direct URL, a resume) has nowhere to add a
// line; it goes back to step 4.
describe("stepRedirect", () => {
  const group = { id: "g", archivedAt: null } as unknown as Group;
  it("sends Lignes without a group to Groupes", () => {
    expect(stepRedirect("lines", [])).toBe("/setup/groups");
  });
  it("leaves Lignes with a group, and every other step, alone", () => {
    expect(stepRedirect("lines", [group])).toBeNull();
    expect(stepRedirect("groups", [])).toBeNull();
  });
});
