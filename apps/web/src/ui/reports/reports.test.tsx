import type { Id, MonthKey } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { reportChange } from "./report-motion";
import { GroupsReport, MonthlyReport } from "./reports";
import { groupsReport, monthlyReport, monthSwitch } from "./reports-view";

const month = "2026-11" as MonthKey;

describe("Rapports bar geometry", () => {
  it("uses the same baseline growth for the full and compact chart, keeping exact amounts in the link and tooltip", () => {
    const view = monthlyReport(
      [
        {
          month,
          income: 10000,
          spending: 101,
          saved: 0,
          current: false,
          lateChange: null,
          leftover: 0,
        },
      ],
      { income: 0, spending: 0, saved: 0 },
    );
    const html = renderToStaticMarkup(
      <MonthlyReport view={view} range={null} />,
    );
    expect(html).toContain("/reports?month=2026-11#groups");
    expect(html).toContain("dépenses 1 euro 01");
    expect(html).toContain("Dépenses 1,01 €");
    expect(html.match(/data-bar="0"/g)).toHaveLength(6);
    expect(html).toContain("height:1.010%");
    expect(html).toContain("width:1.010%");
  });

  it("keeps the stripe after the plan tick and shares the same moving end across the threshold", () => {
    const groupId = "g" as Id;
    for (const [amount, end] of [
      [0, "100.000%"],
      [5000, "50.000%"],
      [7500, "25.000%"],
    ] as const) {
      const view = groupsReport(
        {
          month,
          groups: [{ groupId, amount, planned: 5000 }],
          unplanned: 10000,
        },
        { groups: [], lines: [], changed: null },
      );
      const html = renderToStaticMarkup(
        <GroupsReport view={view} month={monthSwitch(month, month, month)} />,
      );
      const bar = html.split("</li>")[0] ?? "";
      const segments = [
        ...bar.matchAll(/<span [^>]*data-bar="0"[^>]*style="([^"]*)"/g),
      ].map((s) => s[1]);
      expect(segments).toContain(`inset-inline-end:${end};max-width:50.000%`);
      expect(segments).toContainEqual(
        expect.stringContaining(
          `inset-inline-start:50.000%;inset-inline-end:${end}`,
        ),
      );
    }
  });
});

describe("report navigation", () => {
  const page = { range: 6 as const, groupsMonth: month, month };
  it("only grows the chart on entry and suppresses history and remote changes", () => {
    expect(reportChange(null, page, false)).toBe("enter");
    expect(reportChange(null, page, true)).toBe("quiet");
    expect(reportChange(page, { ...page }, false)).toBe("quiet");
    expect(
      reportChange(
        { ...page, month: null },
        { ...page, month: null, groupsMonth: "2026-12" as MonthKey },
        false,
      ),
    ).toBe("quiet");
  });
  it("distinguishes a range switch from choosing an earlier or later month", () => {
    const next = {
      ...page,
      groupsMonth: "2026-12" as MonthKey,
      month: "2026-12" as MonthKey,
    };
    expect(reportChange(page, { ...page, range: 12 }, false)).toBe("range");
    expect(reportChange(page, next, false)).toBe("next");
    expect(reportChange(next, page, false)).toBe("previous");
    expect(reportChange(next, page, true)).toBe("quiet");
  });
});

describe("Rapports polish (WX5–WX8, WS-10, RW9)", () => {
  const view = monthlyReport(
    [
      {
        month: "2026-11" as MonthKey,
        income: 250000,
        spending: 120000,
        saved: 30000,
        current: false,
        lateChange: -1200,
        leftover: 4000,
      },
      {
        month: "2026-12" as MonthKey,
        income: 250000,
        spending: 60000,
        saved: 0,
        current: true,
        lateChange: null,
        leftover: null,
      },
    ],
    { income: 250000, spending: 150000, saved: 30000 },
  );
  const html = renderToStaticMarkup(<MonthlyReport view={view} range={null} />);
  const chart = html.slice(html.indexOf("<figure"), html.indexOf("</figure>"));
  const table = html.slice(html.indexOf("<table"));
  const compact = html.indexOf('<ul class="flex flex-col medium:hidden"');
  const rows = html.slice(compact, html.indexOf("</ul>", compact));

  it("spreads the months over the chart's width (WX5)", () => {
    const links = [...chart.matchAll(/<a [^>]*class="([^"]*)"/g)];
    expect(links).toHaveLength(2);
    for (const [, cls] of links) expect(cls).toMatch(/\bflex-1\b/);
  });

  it("keeps the late-change icon out of the figure and the axis label (WX6)", () => {
    expect(table.match(/data-late-slot/g)).toHaveLength(3);
    const icon = chart.match(/<span[^>]*>edit_calendar<\/span>/)?.[0];
    expect(icon).toContain("absolute");
  });

  it("gives the current month the same slots on compact (WX7)", () => {
    const items = rows.split("</li>");
    expect(items[0]?.match(/<dt/g)).toHaveLength(4);
    expect(items[1]?.match(/<dt/g)).toHaveLength(4);
  });

  it("names a past month not closed yet à clôturer, not en cours (WX7)", () => {
    const pending = monthlyReport(
      [
        {
          month: "2026-10" as MonthKey,
          income: 250000,
          spending: 120000,
          saved: 30000,
          current: false,
          lateChange: null,
          leftover: 4000,
        },
        {
          month: "2026-11" as MonthKey,
          income: 250000,
          spending: 120000,
          saved: 30000,
          current: false,
          lateChange: null,
          leftover: null,
        },
        {
          month: "2026-12" as MonthKey,
          income: 250000,
          spending: 60000,
          saved: 0,
          current: true,
          lateChange: null,
          leftover: null,
        },
      ],
      { income: 250000, spending: 150000, saved: 30000 },
    );
    const markup = renderToStaticMarkup(
      <MonthlyReport view={pending} range={null} />,
    );
    const start = markup.indexOf('<ul class="flex flex-col medium:hidden"');
    const items = markup
      .slice(start, markup.indexOf("</ul>", start))
      .split("</li>");
    const past = items.find((li) => li.includes("Novembre"));
    const now = items.find((li) => li.includes("Décembre"));
    expect(past).toContain("à clôturer");
    expect(past).not.toContain("en cours");
    expect(now).toContain("en cours");
    expect(now).not.toContain("à clôturer");
  });

  it("draws axis amounts with the money helper (RW9)", () => {
    expect(chart).toMatch(/>1\u202F\d{3}</);
  });

  it("names the groups on the column edge and draws the shared over hatch (WX8, WS-10)", () => {
    const groups = renderToStaticMarkup(
      <GroupsReport
        view={groupsReport(
          {
            month,
            groups: [{ groupId: "g" as Id, amount: 7500, planned: 5000 }],
            unplanned: 0,
          },
          { groups: [], lines: [], changed: null },
        )}
        month={monthSwitch(month, month, month)}
      />,
    );
    expect(groups.match(/<a [^>]*class="([^"]*)"/)?.[1]).toMatch(/-mx-2/);
    expect(groups).toContain("var(--color-over) 0 2px, transparent 2px 5px");
  });
});
