// What Rapports' parts draw and say on the example world's 10 December
// (the lock). Behaviour in a browser, the motions included: e2e/reports.spec.ts.
import {
  type IsoDate,
  type MonthKey,
  type RapportsView,
  rapportsView,
} from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WhereBars } from "./reports-bars";
import { barsAt } from "./reports-content";
import { ReportsPocket } from "./reports-pocket";
import { reportsData } from "./reports-view";

const data = reportsData(stateFromWorld(W), "2026-12-10" as IsoDate);
if (!data) throw new Error("the example world has its rules");
const months = data.bundle.months;
const none = () => {};
const plain = (html: string) => html.replace(/[  ]/g, " ");

const pocket = (view: RapportsView) =>
  plain(
    renderToStaticMarkup(
      <ReportsPocket view={view} today={W.today} onRead={none} />,
    ),
  );
const where = (view: RapportsView, open: "everyday" | null = null) =>
  plain(
    renderToStaticMarkup(
      <WhereBars data={data} view={view} open={open} onToggle={none} />,
    ),
  );

describe("the pocket", () => {
  it("the columns are one slider named Mois, at all the months, with no ×", () => {
    const html = pocket(rapportsView(months, null));
    expect(html).toContain('role="slider"');
    expect(html).not.toContain("//");
    expect(html).not.toContain("data-pocket-pages");
    expect(html).toContain("data-dots-room");
    expect(html).toContain('aria-label="Mois"');
    expect(html).toContain('aria-valuemax="6"');
    expect(html).toContain('aria-valuenow="6"');
    expect(html).toContain(
      'aria-valuetext="tous les mois clôturés, 2 209,08 € épargnés"',
    );
    expect(html).not.toContain("Revenir à tous les mois");
    expect(html).toContain("Épargné de juillet à novembre");
    expect(html).toContain("dont 592,40 € de restes du mois");
    // Six columns; nothing dimmed.
    expect(html.match(/data-column=/g)).toHaveLength(6);
    expect(html).not.toContain("opacity-50");
  });

  it("octobre read: the ×, the others dimmed, its value text", () => {
    const html = pocket(rapportsView(months, "2026-10" as MonthKey));
    expect(html).toContain('aria-label="Revenir à tous les mois"');
    expect(html).toContain('aria-valuenow="3"');
    expect(html).toContain('aria-valuetext="octobre, 560,17 € épargnés"');
    expect(html.match(/opacity-50/g)).toHaveLength(5);
  });

  it("a month to close waits in the pocket's mouth with _Clôturer_", () => {
    const open = months.map((m) =>
      m.month === "2026-11" ? { ...m, status: "toClose" as const } : m,
    );
    const html = pocket(rapportsView(open, null));
    expect(html).toContain("Novembre est à clôturer");
    expect(html).toContain("Il comptera ensuite ici");
    expect(html).toContain('href="/close/2026-11"');
  });

  it("they move for a month read or an own write, never for another device's", () => {
    const start = { data, reading: null, move: true };
    const synced = { ...data };
    expect(barsAt(start, data, null, false)).toBe(start);
    expect(barsAt(start, synced, null, false).move).toBe(false);
    expect(barsAt(start, synced, null, true).move).toBe(true);
    const october = "2026-10" as MonthKey;
    expect(barsAt(start, data, october, false).move).toBe(true);
    // Drawn again with nothing new: as it was, midway too.
    const still = barsAt(start, synced, null, false);
    expect(barsAt(still, synced, null, true)).toBe(still);
  });
  it("lengths ease by the shared bar class, dimming fades in both modes", () => {
    const html = pocket(rapportsView(months, null));
    // globals.css: `.m-bar-plan` moves only without reduced motion (M12).
    expect(html).toContain("m-bar-plan");
    expect(html).toContain(
      "transition-opacity duration-(--duration-effects-fast)",
    );
    expect(html).not.toMatch(/transition-\[height\]|motion-safe:/);
  });
});

describe("Où sont passés tes 2 580 €", () => {
  it("four buttons in the average's order, each saying its amount and whether it is open", () => {
    const html = where(rapportsView(months, null), "everyday");
    const labels = [
      ...html.matchAll(/aria-label="([^"]+)"|class="sr-only">([^<]+)</g),
    ].map((m) => m[1] ?? m[2]);
    expect(labels).toEqual([
      "Où sont passés tes 2 580 €",
      "À date fixe, 1 189 € par mois",
      "Hors plan, 484 € par mois",
      "Au fil du mois, 461 € par mois",
      "Épargné, 442 € par mois",
    ]);
    expect(html.match(/aria-expanded="true"/g)).toHaveLength(1);
    expect(html).toContain("par mois</span>");
    expect(html).toContain("Courses");
    expect(html).toContain("sur 153 €");
    expect(html).toContain("Voir les opérations");
    expect(html.replace(/<[^>]+>/g, "")).toContain(
      "2 135 € dépensés par mois, 18 € gardés pour décembre.",
    );
  });

  it("overview links have no implicit monthly scope", () => {
    const html = where(rapportsView(months, null), "everyday");
    expect(html).toContain("/activity?unplanned=1");
    expect(html).toContain("/activity#line=");
    expect(html).not.toContain("period=counted");
  });

  it("a line is a link to its operations; what has nowhere to go stays text (HZ-35, 36)", () => {
    const every = where(rapportsView(months, null), "everyday");
    expect(every).toMatch(/<a [^>]*report-link[^>]*>.*?Courses/);
    const saved = (month: string | null) =>
      where(rapportsView(months, month as MonthKey | null))
        .split("Restes du mois")[0]
        ?.split("report-line")
        .at(-1);
    expect(saved(null)).toContain("<div");
    expect(saved("2026-10")).toContain('href="/close/2026-10"');
  });

  it("a bar with no associated lines never links to the whole ledger", () => {
    const blank = {
      ...data,
      bundle: {
        ...data.bundle,
        months: months.map((m) => ({ ...m, lines: [] })),
      },
    };
    for (const month of [null, "2026-10" as MonthKey]) {
      const html = renderToStaticMarkup(
        <WhereBars
          data={blank}
          view={rapportsView(months, month)}
          open="everyday"
          onToggle={none}
        />,
      );
      expect(html).not.toContain('href="/activity"');
      expect(html).not.toContain('href="/activity?month=2026-10"');
    }
  });

  it("octobre: _d’habitude_ beside the far bars, _Voir octobre dans Activité_ on its month", () => {
    const html = where(rapportsView(months, "2026-10" as MonthKey));
    expect(html).toContain("d’habitude 484 €");
    expect(html).toContain("d’habitude 442 €");
    expect(html).toContain("Voir octobre dans Activité");
    expect(html).toContain(
      "/activity?month=2026-10&amp;period=counted&amp;unplanned=1",
    );
    expect(html).not.toContain("par mois</span>");
  });
});
