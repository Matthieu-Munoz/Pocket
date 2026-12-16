// Home and Activity on 3 January with the voucher card on the 2nd (owner
// round 3, design §4; Task U2): Home is still décembre, Courses and
// Titres-restaurant are janvier's, and each says so.
import {
  activityBundle,
  addBundle,
  type Id,
  type IsoDate,
  type MonthKey,
  NBSP,
} from "@pocket/shared";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import {
  ownMonthExpense,
  ownMonthWorld,
} from "@pocket/shared/fixtures/own-month";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { lineHeaderOnStore } from "@/ui/activity/activity-local";
import { detailRows } from "@/ui/activity/detail";
import { rowView, segmentsText } from "@/ui/activity/rows";
import { addDataFrom } from "@/ui/add/add-local";
import {
  addContext,
  leftAfterSave,
  plannedByLine,
  savedMessage,
} from "@/ui/add/add-view";
import {
  countsForOf,
  countsForShown,
  newDraft,
  selectLine,
  setAmountText,
  validateDraft,
} from "@/ui/add/draft";
import { WithLocalStore } from "@/ui/plan/local-data.testing";
import { SnackbarProvider } from "@/ui/system/snackbar";
import { homeData } from "./home-data";
import { HomeScreen } from "./home-screen";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh() {}, push() {}, replace() {}, prefetch() {} }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

const THIRD = "2027-01-03" as IsoDate;
const JAN = "2027-01" as MonthKey;
const COURSES = X.lines.courses;
const TITRES = X.lines.titresRestaurant;
const spent = ownMonthExpense({ date: THIRD, amount: 2000 });
const stateOf = (startDay: number | null, rows = [spent]) => {
  const world = ownMonthWorld(startDay);
  return stateFromWorld({
    ...world,
    transactions: [...world.transactions, ...rows],
  });
};
const plain = (s: string) => s.replace(/[  ]/g, " ");
const home = (startDay: number | null, rows = [spent]) => {
  const data = homeData(stateOf(startDay, rows), { today: THIRD });
  if (data.kind !== "month") throw new Error("setup");
  return plain(
    renderToStaticMarkup(
      <WithLocalStore>
        <SnackbarProvider>
          <HomeScreen data={data} />
        </SnackbarProvider>
      </WithLocalStore>,
    ),
  );
};
describe("Home, still décembre", () => {
  const panels = (html: string) => html.replace(/<[^>]*>/g, "");
  it("Courses has janvier's figures, up to its own month's end", () => {
    // 140 € in janvier, 20 € spent; décembre ends on the 4th.
    expect(panels(home(2))).toContain("et 120 € jusqu’au 1er février");
    expect(panels(home(null))).not.toContain("février");
  });

  it("Titres-restaurant is due for janvier: it waits, under two slips or in À faire", () => {
    expect(home(2)).toContain("À faire, ");
    expect(home(2)).toContain("et 3 autres");
  });
});

describe("the line's header", () => {
  const header = (month: MonthKey | null) =>
    lineHeaderOnStore(stateOf(2), COURSES, month, THIRD);
  it("the line's own month, asked for or not, is named: no switcher shows there", () => {
    const own = { month: JAN, shown: "2026-12", kind: "current" };
    expect(header(null)).toMatchObject(own);
    expect(header(JAN)).toMatchObject(own);
  });

  it("another month, or no account setting: nothing more than before", () => {
    const nov = "2026-11" as MonthKey;
    expect(header(nov)).toMatchObject({ month: nov, shown: nov });
    const usual = (month: MonthKey | null) =>
      lineHeaderOnStore(stateOf(null), COURSES, month, THIRD);
    expect(usual(null)).toMatchObject({ month: "2026-12", shown: "2026-12" });
    expect(usual(JAN)).toMatchObject({ month: JAN, shown: JAN });
  });
});

describe("Activity explains the row", () => {
  it("Compte pour janvier, in the list and in the detail", () => {
    const bundle = activityBundle(stateOf(2), {
      today: THIRD,
      query: { month: JAN },
      month: JAN,
    });
    const tx = bundle.transactions.find((t) => t.id === spent.id);
    if (!tx) throw new Error("not in janvier");
    const row = rowView(tx, bundle);
    expect(segmentsText(row.secondary)).toContain("Compte pour janvier");
    expect(row.label).toContain("compte pour janvier");
    expect(detailRows(tx, bundle)).toContainEqual({
      icon: "event_repeat",
      label: "Compte pour",
      value: "Janvier",
    });
    const usual = activityBundle(stateOf(null), {
      today: THIRD,
      query: { month: "2026-12" as MonthKey },
    });
    const same = usual.transactions.find((t) => t.id === spent.id);
    if (!same) throw new Error("not in décembre");
    expect(segmentsText(rowView(same, usual).secondary)).not.toContain(
      "Compte pour",
    );
  });
});

describe("Add", () => {
  const data = addDataFrom(addBundle(stateOf(2, []), { today: THIRD }));
  const ctx = addContext(data);
  const draft = setAmountText(selectLine(newDraft(ctx), COURSES, ctx), "12");

  it("the chip says janvier, and what's left is janvier's after the save", () => {
    expect(countsForShown(draft, ctx)).toBe(true);
    expect(countsForOf(draft, ctx)).toBe(JAN);
    const saved = validateDraft(draft, ctx);
    if (!saved.ok) throw new Error("refused");
    const progress = data.progress.find((p) => p.lineId === COURSES);
    if (!progress) throw new Error("no progress");
    expect(progress).toMatchObject({ month: JAN, spent: 0 });
    const left = leftAfterSave(progress, saved.body);
    expect(left).not.toBeNull();
    const line = data.lines.find((l) => l.id === COURSES) ?? null;
    expect(savedMessage(draft, { line, left })).toMatch(
      new RegExp(`^Courses${NBSP}: reste `),
    );
    // Picked by hand for décembre: that isn't the figure on screen.
    expect(
      leftAfterSave(progress, {
        ...saved.body,
        countsFor: "2026-12" as MonthKey,
      }),
    ).toBeNull();
  });

  it("a line's planned amount is its own month's", () => {
    const world = ownMonthWorld(2);
    const state = stateFromWorld({
      ...world,
      overrides: [
        ...world.overrides,
        {
          id: "01939a00-0000-7000-8000-00000000c001" as Id,
          lineId: TITRES,
          month: JAN,
          amount: 12300,
          createdAt: spent.createdAt,
          updatedAt: spent.updatedAt,
        },
      ],
    });
    const planned = plannedByLine(
      addDataFrom(addBundle(state, { today: THIRD })),
    );
    expect(planned.get(TITRES)).toBe(12300);
  });
});
