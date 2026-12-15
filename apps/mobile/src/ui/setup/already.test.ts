import type { Cents, Id, IsoDate, PlanContext } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import {
  type AlreadyInput,
  alreadyRows,
  beforePocketBody,
  dayToDayLines,
  plannedHint,
  preChecked,
  rowLabel,
  sinceSentence,
  splitView,
} from "./already";

const L = exampleIds.lines;
const plain = (s: string) => s.replace(/[  ]/g, " ");

// Setup as the example world would run it on 10 décembre: its plan, nothing
// logged yet (setup.md § Step 6). Ordinateur is illustration only.
const excluded = new Set<string>(exampleWorld.baselineExcludes);
const ctx: PlanContext = {
  rules: exampleWorld.rules,
  groups: exampleWorld.groups,
  lines: exampleWorld.lines.filter((l) => !excluded.has(l.id)),
  overrides: [],
  transactions: [],
  carried: [],
  pendingTransfers: [],
  pots: exampleWorld.pots.map((p) => ({ ...p, balance: 0, owedBack: 0 })),
  accounts: exampleWorld.accounts,
  closes: [],
};
const today = "2026-12-10" as IsoDate;

const names = (rows: { line: { name: string } }[]) =>
  rows.map((r) => r.line.name);

describe("alreadyRows (setup.md § Step 6)", () => {
  const rows = alreadyRows(today, ctx);

  it("lists the dated lines due up to today, income first on a day", () => {
    expect(names(rows)).toEqual([
      "Salaire",
      "Titres-restaurant",
      "Loyer",
      "Voyage",
      "Épargne générale",
      "Électricité",
      "Prêt auto",
    ]);
  });

  it("due before today: pre-checked; due today: unchecked", () => {
    const checked = rows.filter((r) => preChecked(r, today));
    expect(names(checked)).toEqual([
      "Salaire",
      "Titres-restaurant",
      "Loyer",
      "Voyage",
      "Épargne générale",
    ]);
  });

  it("lines due later and day-to-day lines aren't listed", () => {
    for (const later of ["Téléphone", "Netflix", "Prêt étudiant", "Courses"]) {
      expect(names(rows)).not.toContain(later);
    }
  });

  it("carries the planned amount", () => {
    expect(rows.find((r) => r.line.id === L.salaire)?.planned).toBe(240000);
    expect(rows.find((r) => r.line.id === L.pretAuto)?.planned).toBe(21600);
  });

  it("on the budget month's first day nothing is due before today", () => {
    const first = alreadyRows("2026-12-05" as IsoDate, ctx);
    expect(first.every((r) => !preChecked(r, "2026-12-05" as IsoDate))).toBe(
      true,
    );
  });
});

describe("dayToDayLines", () => {
  it("the spending lines of the month, in plan order, with their plan", () => {
    const lines = dayToDayLines(today, ctx);
    expect(names(lines)).toEqual([
      "Courses",
      "Carburant",
      "Sorties",
      "Coiffeur",
      "Animaux",
      "Cadeaux",
    ]);
    expect(lines.find((l) => l.line.id === L.carburant)?.planned).toBe(8000);
  });
});

describe("sinceSentence and rowLabel (09-content § Setup)", () => {
  it("the help names the month's first day", () => {
    expect(plain(sinceSentence(today, ctx.rules))).toBe(
      "Tes soldes d’aujourd’hui en tiennent déjà compte. Coche ce qui est passé depuis le 5 décembre.",
    );
  });

  it("a row says the line and its plan (setup.md § Accessibility)", () => {
    const row = alreadyRows(today, ctx)[0];
    if (!row) throw new Error("no row");
    expect(rowLabel(row)).toBe("Salaire, 2400 euros prévus");
  });
});

describe("beforePocketBody", () => {
  const rows = alreadyRows(today, ctx);
  const input = (over: Partial<AlreadyInput> = {}): AlreadyInput => ({
    checked: new Set(
      rows.filter((r) => preChecked(r, today)).map((r) => r.line.id),
    ),
    amounts: new Map(),
    total: null,
    detail: false,
    byLine: new Map(),
    ...over,
  });

  it("checked lines at their plan; an edited amount wins", () => {
    const result = beforePocketBody(
      rows,
      input({ amounts: new Map([[L.loyer, 79000 as Cents]]) }),
    );
    if (!result.ok) throw new Error("refused");
    expect(result.body.lines).toEqual([
      { lineId: L.salaire, amount: 240000 },
      { lineId: L.titresRestaurant, amount: 18000 },
      { lineId: L.loyer, amount: 79000 },
      { lineId: L.voyage, amount: 20000 },
      { lineId: L.epargneGenerale, amount: 10000 },
    ]);
    expect(result.body.spent).toEqual([]);
  });

  it("the day-to-day total counts hors plan without detail", () => {
    const result = beforePocketBody(rows, input({ total: 27670 }));
    if (!result.ok) throw new Error("refused");
    expect(result.body.spent).toEqual([{ lineId: null, amount: 27670 }]);
  });

  it("with detail: one entry per line, the rest of the total hors plan", () => {
    const result = beforePocketBody(
      rows,
      input({
        total: 27670,
        detail: true,
        byLine: new Map<Id, Cents | null>([
          [L.courses, 12000],
          [L.carburant, 4500],
          [L.sorties, null],
        ]),
      }),
    );
    if (!result.ok) throw new Error("refused");
    expect(result.body.spent).toEqual([
      { lineId: L.courses, amount: 12000 },
      { lineId: L.carburant, amount: 4500 },
      { lineId: null, amount: 11170 },
    ]);
  });

  it("details above the total: just the details", () => {
    const result = beforePocketBody(
      rows,
      input({
        total: 1000,
        detail: true,
        byLine: new Map<Id, Cents | null>([[L.courses, 12000]]),
      }),
    );
    if (!result.ok) throw new Error("refused");
    expect(result.body.spent).toEqual([{ lineId: L.courses, amount: 12000 }]);
  });

  it("a checked line emptied asks for an amount; unchecked ones don't count", () => {
    const result = beforePocketBody(
      rows,
      input({
        amounts: new Map<Id, Cents | null>([
          [L.salaire, null],
          [L.pretAuto, null],
        ]),
      }),
    );
    expect(result).toEqual({
      ok: false,
      errors: new Map([[L.salaire, "Indique un montant"]]),
    });
  });
});

describe("splitView: the total, shared out by line (audit S9)", () => {
  const split = (total: number | null, ...byLine: (number | null)[]) =>
    splitView(
      total as Cents | null,
      new Map(byLine.map((c, i) => [`l${i}` as Id, c as Cents | null])),
    );
  const text = (...a: Parameters<typeof split>) =>
    plain(split(...a)?.text ?? "");

  it("counts down as the lines take their part", () => {
    expect(text(27670)).toBe("276,70 € à répartir");
    expect(text(27670, 6430, null)).toBe("212,40 € à répartir");
    expect(text(27670, 27670)).toBe("0 € à répartir");
  });

  it("says what goes past the total", () => {
    expect(text(27670, 29670)).toBe("20 € de trop");
  });

  it("reads its amount in words", () => {
    expect(split(27670, 6430)?.spoken).toBe("212 euros 40 à répartir");
    expect(split(27670, 29670)?.spoken).toBe("20 euros de trop");
  });

  it("says nothing without a total: there is nothing to share out", () => {
    expect(split(null, 5000)).toBeNull();
  });

  it("puts each line's plan before the field's own €: _sur 155_ €", () => {
    expect(plannedHint(15500 as Cents)).toBe("sur 155");
    expect(plannedHint(3550 as Cents)).toBe("sur 35,50");
  });
});
