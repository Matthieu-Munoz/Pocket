// The locked Clôture's pure parts (prototypes/cloture-point; month-close.md
// § As locked): the header, the slips, the pocket with Plan's bar, the
// month in detail and where a closed month's leftover went. Novembre is the
// prototype's month: 2 580 € in, Électricité 68 € to confirm (71,20 € once
// validated), Cadeaux carrying 30 € into décembre.
import {
  type Cents,
  closePreview,
  closeSnapshot,
  type Id,
  type MonthKey,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import {
  inputOf,
  NOV,
  worldWithNovembre,
} from "../../../../../packages/shared/src/engine/close.testkit";
import {
  closeDetailView,
  closedWhere,
  closeHeader,
  closePocketView,
  closeSlips,
  expectedLeftover,
  potTileView,
  shareInputOf,
} from "./close-lock";

const L = exampleIds.lines;
const lines = exampleWorld.lines;
const s = (v: unknown): unknown =>
  JSON.parse(JSON.stringify(v ?? null).replace(/[  ]/g, " "));

const open = closePreview(
  inputOf(worldWithNovembre({ reopened: true }), NOV),
  [],
);
const ready = closePreview(
  inputOf(worldWithNovembre({ reopened: true }), NOV),
  [{ lineId: L.electricite, resolution: "validated", amount: 7120 as Cents }],
);
const nameOf = (id: string) => lines.find((l) => l.id === id)?.name ?? "";

describe("the header", () => {
  it("open: Clôturer novembre, Du 5 novembre au 4 décembre", () => {
    expect(s(closeHeader(NOV, ready.range, null))).toEqual({
      title: "Clôturer novembre",
      sub: "Du 5 novembre au 4 décembre",
    });
  });

  it("closed: Novembre, Clôturé le 5 décembre", () => {
    expect(
      s(
        closeHeader(NOV, ready.range, { closedAt: "2026-12-05T18:00:00.000Z" }),
      ),
    ).toEqual({ title: "Novembre", sub: "Clôturé le 5 décembre" });
  });
});

describe("the slips, the front one first", () => {
  it("one bill: its own slip, then the leftover by its name", () => {
    expect(
      closeSlips({
        unresolved: open.unresolved,
        nameOf,
        leftover: 12640 as Cents,
      }),
    ).toEqual([
      { id: `due:${L.electricite}`, name: "Électricité" },
      { id: "left", name: "Le reste du mois" },
    ]);
  });

  it("several bills: one slip, 5 à confirmer", () => {
    const five = Array.from({ length: 5 }, () => open.unresolved[0]);
    expect(
      closeSlips({
        unresolved: five as never,
        nameOf,
        leftover: -15000 as Cents,
      }).map((x) => x.name),
    ).toEqual(["5 à confirmer", "Ce qui manque"]);
  });

  it("nothing left: Clôturer", () => {
    expect(
      closeSlips({ unresolved: [], nameOf, leftover: 0 as Cents }),
    ).toEqual([{ id: "left", name: "Clôturer" }]);
  });
});

describe("the pocket", () => {
  it("a bill to confirm: Il devrait rester, in pencil, at its planned amount", () => {
    const expected = expectedLeftover(open);
    expect(expected).toBe(12960);
    const view = closePocketView({
      snapshot: closeSnapshot(open),
      month: NOV,
      expected,
      unresolved: 1,
    });
    expect(s(view.label)).toBe("Il devrait rester");
    expect(view.pencil).toBe(true);
    expect(view.amount).toBe(12960);
  });

  it("confirmed: Reste de novembre in ink, the margin planned under it, Plan's bar with the leftover in yellow", () => {
    const view = closePocketView({
      snapshot: closeSnapshot(ready),
      month: NOV,
      expected: ready.leftover,
      unresolved: 0,
    });
    expect(s(view.label)).toBe("Reste de novembre");
    expect(view.pencil).toBe(false);
    expect(view.amount).toBe(12640);
    expect(s(view.under)).toMatch(/^sur .+ de marge prévue$/);
    expect(view.split.parts.map((p) => p.kind)).toEqual([
      "fixed",
      "everyday",
      "unplanned",
      "savings",
      "leftover",
    ]);
    // Money carried to the next month counts in everyday spending.
    const everyday = view.split.parts.find((p) => p.kind === "everyday");
    const unplanned = view.split.parts.find((p) => p.kind === "unplanned");
    expect(everyday?.label).toBe("Au fil du mois");
    expect(everyday && unplanned && everyday.ratio > 0).toBe(true);
    expect(view.split.marker).toBeNull();
    const sum = view.split.parts.reduce((a, p) => a + p.ratio, 0);
    expect(sum).toBeCloseTo(1, 5);
    expect(s(view.split.spoken)).toMatch(
      /^À date fixe .+, sur 2 580 € de revenus$/,
    );
  });

  it("a month that went over: Il a manqué, the income marker", () => {
    const snapshot = {
      ...closeSnapshot(ready),
      leftover: -15000 as Cents,
      unplanned: (closeSnapshot(ready).unplanned + 27640) as Cents,
    };
    const view = closePocketView({
      snapshot,
      month: NOV,
      expected: -15000 as Cents,
      unresolved: 0,
    });
    expect(s(view.label)).toBe("Il a manqué");
    expect(view.amount).toBe(15000);
    expect(view.split.parts.some((p) => p.kind === "leftover")).toBe(false);
    expect(view.split.marker).not.toBeNull();
    expect(view.split.marker).toBeLessThan(1);
  });
});

describe("Novembre en détail: one sum, from income to the leftover", () => {
  const detail = closeDetailView({
    snapshot: closeSnapshot(ready),
    lines,
    month: NOV,
    unresolved: [],
    skipped: [],
    unplanned: [{ name: "Lunettes", amount: 26400 as Cents }],
  });

  it("the groups in order, signed, then the total", () => {
    expect(s(detail.title)).toBe("Novembre en détail");
    expect(s(detail.groups.map((g) => [g.label, g.amount]))).toEqual([
      ["Revenus", "+ 2 580 €"],
      ["À date fixe", "− 1 191,68 €"],
      ["Au fil du mois", "− 390,70 €"],
      ["Épargne", "− 329,17 €"],
      ["Hors plan", "− 512,05 €"],
      ["Reporté sur décembre", "− 30 €"],
    ]);
    expect(s(detail.total)).toEqual({
      label: "Reste de novembre",
      amount: "126,40 €",
      pencil: false,
    });
  });

  it("a row shows the plan in pencil only when it differs, and what carries", () => {
    const day = detail.groups.find((g) => g.key === "spending");
    const courses = day?.rows.find((r) => r.name === "Courses");
    expect(s(courses)).toEqual({
      name: "Courses",
      amount: "141,30 €",
      plan: "sur 150 €",
      note: null,
    });
    const cadeaux = day?.rows.find((r) => r.name === "Cadeaux");
    expect(s(cadeaux?.note)).toBe("30 € passent en décembre");
    const income = detail.groups.find((g) => g.key === "income");
    expect(income?.rows.every((r) => r.plan === null)).toBe(true);
    expect(s(detail.groups.find((g) => g.key === "unplanned")?.rows)).toEqual([
      { name: "Lunettes", amount: "264 €", plan: null, note: null },
    ]);
  });

  it("a bill to confirm: at its plan, à confirmer, its group and the total in pencil", () => {
    const pending = closeDetailView({
      snapshot: closeSnapshot(open),
      lines,
      month: NOV,
      unresolved: open.unresolved,
      skipped: [],
      unplanned: [],
    });
    const fixed = pending.groups.find((g) => g.key === "bill");
    expect(fixed?.pencil).toBe(true);
    expect(s(fixed?.amount)).toBe("− 1 188,48 €");
    expect(s(fixed?.rows.find((r) => r.name === "Électricité"))).toEqual({
      name: "Électricité",
      amount: "68 €",
      plan: null,
      note: "à confirmer",
    });
    expect(s(pending.total)).toEqual({
      label: "Reste de novembre",
      amount: "129,60 €",
      pencil: true,
    });
  });

  it("a bill not paid this month: 0 €, pas ce mois-ci", () => {
    const skipped = closeDetailView({
      snapshot: closeSnapshot(open),
      lines,
      month: NOV,
      unresolved: [],
      skipped: [L.electricite as Id],
      unplanned: [],
    });
    const row = skipped.groups
      .find((g) => g.key === "bill")
      ?.rows.find((r) => r.name === "Électricité");
    expect(s(row)).toEqual({
      name: "Électricité",
      amount: "0 €",
      plan: null,
      note: "pas ce mois-ci",
    });
  });
});

describe("the leftover's share", () => {
  it("the leftover less what a done transfer already sent, the next month's days", () => {
    const input = shareInputOf(
      { ...ready, alreadySent: { potId: "p" as Id, amount: 2640 as Cents } },
      [
        {
          id: "p" as Id,
          name: "Voyage",
          balance: 167360 as Cents,
          available: 167360 as Cents,
          targetAmount: 300000 as Cents,
        },
      ],
      31,
    );
    expect(input.leftover).toBe(10000);
    expect(input.nextMonthDays).toBe(31);
    expect(input.pots).toHaveLength(1);
  });

  it("a pot's tile: its later level, light up to the higher, solid to the lower", () => {
    const up = potTileView(
      {
        id: "p" as Id,
        name: "Voyage",
        icon: "flight",
        color: "mimosa",
        balance: 167360 as Cents,
        goal: 300000 as Cents,
      },
      180000 as Cents,
    );
    expect(up.level).toBeCloseTo(167360 / 300000);
    expect(up.laterLevel).toBeCloseTo(0.6);
    expect(s(up.amount)).toBe("1 800 €");
    expect(s(up.goal)).toBe("sur 3 000 €");
    const down = potTileView(
      {
        id: "a" as Id,
        name: "Assurance auto",
        icon: "directions_car",
        color: "mimosa",
        balance: 11668 as Cents,
        goal: null,
      },
      0 as Cents,
    );
    expect(down.level).toBe(0);
    expect(down.laterLevel).toBe(1);
    expect(down.goal).toBe("");
  });
});

describe("where a closed month's leftover went", () => {
  const nov = "2026-11" as MonthKey;
  it("all to a pot", () => {
    expect(
      s(
        closedWhere({
          leftover: 12640 as Cents,
          split: { pot: 12640, nextMonth: 0 },
          potName: "Voyage",
          month: nov,
        }),
      ),
    ).toBe("Mis dans ta poche Voyage");
  });
  it("shared: the rest for décembre", () => {
    expect(
      s(
        closedWhere({
          leftover: 12640 as Cents,
          split: { pot: 12000, nextMonth: 640 },
          potName: "Voyage",
          month: nov,
        }),
      ),
    ).toBe("Mis dans ta poche Voyage, 6,40 € pour décembre");
  });
  it("over, taken from a pot, the rest on décembre", () => {
    expect(
      s(
        closedWhere({
          leftover: -15000 as Cents,
          split: { pot: -11668, nextMonth: -3332 },
          potName: "Assurance auto",
          month: nov,
        }),
      ),
    ).toBe("Pris dans ta poche Assurance auto, 33,32 € sur décembre");
  });
  it("kept, caught up, nothing", () => {
    expect(
      s(
        closedWhere({
          leftover: 12640 as Cents,
          split: { pot: 0, nextMonth: 12640 },
          potName: null,
          month: nov,
        }),
      ),
    ).toBe("Gardé pour décembre");
    expect(
      s(
        closedWhere({
          leftover: -500 as Cents,
          split: { pot: 0, nextMonth: -500 },
          potName: null,
          month: nov,
        }),
      ),
    ).toBe("À rattraper en décembre");
    expect(
      s(
        closedWhere({
          leftover: 0 as Cents,
          split: { pot: 0, nextMonth: 0 },
          potName: null,
          month: nov,
        }),
      ),
    ).toBe("Tout a servi");
  });
});
