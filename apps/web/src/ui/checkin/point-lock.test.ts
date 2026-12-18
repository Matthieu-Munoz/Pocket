// Point de la semaine as locked (weekly-check-in.md § As locked;
// prototypes/cloture-point): the example week, 7 to 13 December, opened on
// Sunday evening: Pharmacie to file, then the balance.
import type { Cents, Id, IsoDate } from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { logAutomaticForTest, TestStore } from "@pocket/shared/views/testing";
import { describe, expect, it } from "vitest";
import { checkInDataOf } from "./checkin-view";
import {
  chipViews,
  dayRows,
  nextWeekLeft,
  pointHeader,
  pointPocketView,
  pointSlips,
  purchaseView,
  weekBars,
  weekFinish,
} from "./point-lock";

const today = "2026-12-13" as IsoDate;
const store = new TestStore(W, today);
logAutomaticForTest(store, today);
const data = checkInDataOf(store.state, {
  today,
  now: new Date("2026-12-13T18:00:00.000Z"),
});
if (data.kind !== "review") throw new Error("no review");
const { point } = data;
const s = (v: unknown): unknown =>
  JSON.parse(JSON.stringify(v ?? null).replace(/[  ]/g, " "));

describe("the header", () => {
  it("Point de la semaine, Du 7 au 13 décembre; once done, Fait dimanche à 19 h 05", () => {
    expect(s(pointHeader(data.review.week, null))).toEqual({
      title: "Point de la semaine",
      sub: "Du 7 au 13 décembre",
    });
    expect(pointHeader(data.review.week, "2026-12-13T18:05:00.000Z").sub).toBe(
      "Fait dimanche à 19 h 05",
    );
  });
});

describe("the slips", () => {
  it("one per purchase to file, then the balance; what was answered here is gone", () => {
    const all = pointSlips(point, new Set());
    expect(all.map((x) => x.name)).toEqual(["Pharmacie", "Compte courant"]);
    expect(
      pointSlips(point, new Set([X.transactions.pharmacie])).map((x) => x.name),
    ).toEqual(["Compte courant"]);
  });

  it("a purchase: its name, its amount, the day, pas dans ton plan", () => {
    const first = point.slips[0];
    if (first?.kind !== "purchase") throw new Error("purchase");
    expect(s(purchaseView(first.transaction, data))).toEqual({
      title: "Pharmacie",
      amount: "7,40 €",
      sub: "Mercredi 9, pas dans ton plan",
    });
  });

  it("its lines: every everyday line with what it has left, or dépassé", () => {
    const first = point.slips[0];
    if (first?.kind !== "purchase") throw new Error("purchase");
    const chips = chipViews(first.chips, data);
    expect(chips.length).toBeGreaterThan(2);
    const courses = chips.find((c) => c.lineId === X.lines.courses);
    expect(s(courses?.left)).toMatch(/^reste .+ €$/);
    expect(courses?.icon).toBeTruthy();
    const over = chipViews(
      [
        {
          lineId: X.lines.courses as Id,
          left: -2000 as Cents,
          delta: 0 as Cents,
        },
      ],
      data,
    );
    expect(over[0]?.left).toBe("dépassé");
  });
});

describe("the pocket", () => {
  it("Dépensé cette semaine: 172,30 €, seven columns, the yellow part still to file", () => {
    const view = pointPocketView(point, new Set(), null);
    expect(view.label).toBe("Dépensé cette semaine");
    expect(view.amount).toBe(17230);
    expect(view.columns.map((c) => c.label)).toEqual([
      "lun.",
      "mar.",
      "mer.",
      "jeu.",
      "ven.",
      "sam.",
      "dim.",
    ]);
    expect(s(view.key)).toBe("7,40 € à ranger");
    expect(view.columns[2]?.toSort).toBe(740);
    expect(s(view.valueText)).toBe("toute la semaine, 172,30 €");
  });

  it("reading a day: Dépensé mardi 8, its figure", () => {
    const view = pointPocketView(point, new Set(), 1);
    expect(s(view.label)).toBe("Dépensé mardi 8");
    expect(view.amount).toBe(point.days[1]?.spent);
  });

  it("filed here: no longer yellow", () => {
    const view = pointPocketView(
      point,
      new Set([X.transactions.pharmacie]),
      null,
    );
    expect(view.key).toBeNull();
    expect(view.columns[2]?.toSort).toBe(0);
  });
});

describe("under the pocket", () => {
  it("the day's purchases: name, line or à ranger, amount", () => {
    const rows = dayRows(point, data, 2, new Set());
    expect(s(rows.find((r) => r.name === "Pharmacie"))).toMatchObject({
      tag: "à ranger",
      amount: "7,40 €",
    });
  });

  it("Budget de la semaine: Courses, 22 € of 35 €, reste 13 €", () => {
    const bars = weekBars(data);
    expect(s(bars[0]?.end)).toBe("reste 13 €");
    expect(s(bars[0]?.name)).toBe("Courses");
  });

  it("La semaine prochaine: what the current account will hold after it", () => {
    expect(s(nextWeekLeft(data))).toBe(
      "Il restera 1 357,87 € sur ton compte courant.",
    );
  });
});

describe("the week finished (D14 XV)", () => {
  it("slips left: nothing written, the pocket open", () => {
    expect(weekFinish(2, 0, false, false)).toEqual({
      write: false,
      shut: false,
    });
    expect(weekFinish(1, 1, false, true)).toEqual({
      write: false,
      shut: false,
    });
  });

  it("nothing to answer on arrival: no checkIn.done, the pocket shut as it was", () => {
    expect(weekFinish(0, 0, false, true)).toEqual({
      write: false,
      shut: "done",
    });
    expect(weekFinish(0, 0, true, true)).toEqual({
      write: false,
      shut: "done",
    });
  });

  it("the last slip answered here: the stroke at once, checkIn.done once it can't be undone", () => {
    // Annuler still offered: no write, so an undo brings the slip back.
    expect(weekFinish(0, 1, false, false)).toEqual({
      write: false,
      shut: "new",
    });
    expect(weekFinish(0, 1, false, true)).toEqual({ write: true, shut: "new" });
    // Already written (or done before): the stroke still draws in, no write.
    expect(weekFinish(0, 2, true, true)).toEqual({ write: false, shut: "new" });
  });

  it("the last answer undone before it settled: its slip is back, the week open", () => {
    expect(weekFinish(1, 0, false, false)).toEqual({
      write: false,
      shut: false,
    });
  });
});

describe("the lines' icons (D14.6, lineIcon)", () => {
  const withIcon = {
    ...data,
    lines: data.lines.map((l) => ({ ...l, icon: "local_cafe" })),
  };
  it("a tile and a week bar show the line's own icon, else its group's", () => {
    const first = point.slips[0];
    if (first?.kind !== "purchase") throw new Error("no purchase");
    expect(chipViews(first.chips, withIcon)[0]?.icon).toBe("local_cafe");
    expect(weekBars(withIcon)[0]?.icon).toBe("local_cafe");
    const group = (id: string) =>
      data.groups.find(
        (g) => g.id === data.lines.find((l) => l.id === id)?.groupId,
      )?.icon;
    const own = chipViews(first.chips, data)[0];
    expect(own?.icon).toBe(group(own?.lineId ?? ""));
  });
});
