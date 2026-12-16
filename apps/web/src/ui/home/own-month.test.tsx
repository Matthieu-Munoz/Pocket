// Home and Activity on 3 January with the voucher card on the 2nd (owner
// round 3, design §4; Task U2): Home is still décembre, Courses and
// Titres-restaurant are janvier's, and each says so.
import {
  activityBundle,
  addBundle,
  HOME_COPY,
  homeBundle,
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
import { BreakdownRows } from "./breakdown";
import { homeDataFrom } from "./home-local";
import { HomePages } from "./home-pages";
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
  const data = homeDataFrom(
    homeBundle(stateOf(startDay, rows), { today: THIRD }),
  );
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
/** The `<li>` that holds `label`'s link. */
const rowOf = (html: string, label: string) => {
  const at = html.indexOf(`aria-label="${label}`);
  if (at < 0) throw new Error(`no row ${label}`);
  return html.slice(html.lastIndexOf("<li", at), html.indexOf("</li>", at));
};

describe("Home, still décembre", () => {
  const html = home(2);

  it("keeps the forecast above accounts with one highlight and a separate recap", () => {
    const budget = html.indexOf("Au 4 janvier si tu suis le plan");
    const accounts = html.indexOf("Comptes de l’accueil");
    expect(budget).toBeGreaterThan(-1);
    expect(accounts).toBeGreaterThan(budget);
    expect(html).not.toContain(">Si tu suis ton plan<");
    expect(html).toContain(">Voir le détail<");
    expect(html).toContain("En utilisant tout le budget");
    expect(html).toContain(HOME_COPY.upcomingNote);
    const pocket = html.slice(budget, html.indexOf("Dépenses au fil du mois"));
    expect(pocket).toContain("Solde prévu au");
    expect(pocket).toContain('aria-label="Comptes de l’accueil"');
    expect(pocket).toContain(">Comptes<");
    expect(pocket).not.toContain("bg-surface-container");
    expect(html.match(/bg-hero-swipe/g)).toHaveLength(1);
  });

  it("shows a negative forecast warning alongside the account's own date", () => {
    const bundle = homeBundle(stateOf(2), { today: THIRD });
    const account = bundle.kind === "month" && bundle.accountPages?.pages[0];
    if (!account) throw new Error("account");
    const page = renderToStaticMarkup(
      <HomePages
        pages={[
          {
            ...account,
            until: "2027-02-01" as IsoDate,
            figures: { ...account.figures, left: -5000 },
          },
        ]}
        onOpen={() => {}}
        onRecap={() => {}}
      />,
    );
    expect(page).toContain("Solde prévu au 1er février");
    expect(page).toContain("Solde négatif prévu");
    expect(page).not.toContain("Page suivante");
  });

  it("Courses has janvier's figures, and says janvier, seen and heard", () => {
    const row = rowOf(html, "Courses, janvier, cette semaine");
    expect(row).toContain("Cette semaine · janvier");
    expect(row).toContain("Ce mois-ci 20 euros sur 140 prévus");
    expect(html).not.toContain("Sorties, janvier");
  });

  it("the row opens the rows that count for janvier", () => {
    expect(rowOf(html, "Courses, janvier")).toContain(
      `href="/activity?month=2027-01&amp;period=counted&amp;line=${COURSES}"`,
    );
    expect(rowOf(html, "Sorties")).toContain(
      "/activity?month=2026-12&amp;period=counted&amp;",
    );
  });

  it("Titres-restaurant is due for janvier, with Valider, and opens its janvier", () => {
    const row = rowOf(html, "Titres-restaurant, janvier");
    expect(row).toContain("Prévu le 2, à valider");
    expect(row).toContain(" · janvier");
    expect(row).toContain('aria-label="Valider Titres-restaurant"');
    expect(row).toContain(`href="/plan?month=2027-01&amp;line=${TITRES}"`);
  });

  it("over in décembre, the forecast detail opens the line's own décembre", () => {
    const bundle = homeBundle(
      stateOf(2, [
        ownMonthExpense({ date: "2026-12-30" as IsoDate, amount: 140000 }),
      ]),
      { today: THIRD },
    );
    if (bundle.kind !== "month" || !bundle.forecast)
      throw new Error("forecast");
    const over = home(2, [
      ownMonthExpense({ date: "2026-12-30" as IsoDate, amount: 140000 }),
    ]);
    const pocket = over.slice(
      over.indexOf('data-testid="home-hero"'),
      over.indexOf('data-testid="home-pages"'),
    );
    expect(pocket).toContain("Il ne reste rien à dépenser.");
    expect(pocket).not.toContain(">par jour<");
    expect(pocket).not.toContain(HOME_COPY.move);
    expect(pocket).not.toContain("href=");
    const detail = renderToStaticMarkup(
      <BreakdownRows
        view={bundle.forecast.breakdown}
        month={bundle.info.month}
      />,
    );
    expect(detail).toContain(
      `href="/activity?month=2026-12&amp;period=counted&amp;line=${COURSES}"`,
    );
  });

  it("no account setting: no month in any row", () => {
    const usual = home(null);
    expect(usual).not.toContain("· janvier");
    expect(usual).not.toContain(">Janvier<");
    expect(rowOf(usual, "Courses, cette semaine")).toContain(
      "/activity?month=2026-12&amp;period=counted&amp;",
    );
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
