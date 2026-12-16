import type { BreakdownRow, BreakdownView, Id, MonthKey } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { BreakdownRows } from "./breakdown";

const month = "2026-12" as MonthKey;
const entry: BreakdownRow = {
  key: "entry",
  label: "Courses",
  target: "line",
  lineId: "courses" as Id,
  month: "2027-01" as MonthKey,
  text: "25 €",
  spoken: "Courses, 25 euros.",
  amount: 2500,
};
const breakdown: BreakdownView = {
  title: "Budget",
  week: null,
  perDay: null,
  rows: [
    { ...entry, key: "opening", target: "close", month: "2026-11" as MonthKey },
    entry,
    {
      ...entry,
      key: "remaining",
      target: null,
      children: [{ ...entry, target: "override", spoken: "Ajuster Courses" }],
    },
  ],
};
const render = (adjust: boolean) =>
  renderToStaticMarkup(
    <BreakdownRows
      view={breakdown}
      month={month}
      adjust={adjust}
      onOverride={() => {}}
    />,
  );

it("uses each row's own month for the source close and line activity", () => {
  const html = render(false);
  expect(html).toContain('href="/close/2026-11"');
  expect(html).toContain(
    'href="/activity?month=2027-01&amp;period=counted&amp;line=courses"',
  );
});

it("Ajuster le plan exposes adjustments straight away, the regular detail starts collapsed", () => {
  expect(render(false)).not.toContain("Ajuster Courses");
  expect(render(true)).toMatch(/<button[^>]*aria-label="Ajuster Courses"/);
});

it("keeps the contributor and move action in the deficit breakdown", () => {
  const view = {
    ...breakdown,
    move: 4800,
    contributor: {
      lead: "48 € de plus, ",
      text: "dont 20 € hors plan",
      spoken: "dont 20 euros hors plan",
      target: "unplanned" as const,
    },
  };
  const html = renderToStaticMarkup(
    <BreakdownRows view={view} month={month} onMove={() => {}} />,
  );
  expect(html).toContain(
    'href="/activity?month=2026-12&amp;period=counted&amp;unplanned=1"',
  );
  expect(html).toContain("dont 20 euros hors plan");
  expect(html).toContain("Prendre sur une autre ligne");
});

it("links to all accounts from the recap alone", () => {
  const view = { ...breakdown, accounts: true };
  const html = renderToStaticMarkup(
    <BreakdownRows view={view} month={month} />,
  );
  expect(html).toContain('href="/accounts"');
  expect(html).toContain("Voir tous les comptes");
  expect(render(false)).not.toContain('href="/accounts"');
});
