// À venir as the lock draws it (findings ledger WM1, WM4, WM6–WM9, WM14,
// WM15, WP-04, AP-12): rendered on the example world, and its folder scanned.
import { readdirSync, readFileSync } from "node:fs";
import {
  endOfMonthText,
  formatMonth,
  type IsoDate,
  type LocalState,
  type MonthKey,
  OUTLOOK_COPY,
  outlook,
  spokenMoney,
} from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { logAutomaticForTest, TestStore } from "@pocket/shared/views/testing";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TICKET_DATE, TICKET_STRIP } from "@/ui/objects/ticket-strip";

const today = "2026-12-10" as IsoDate;
const store = new TestStore(exampleWorld, today);
logAutomaticForTest(store, today);
let loaded = true;

vi.mock("next/navigation", () => ({
  usePathname: () => "/ahead",
  useRouter: () => ({ push: () => {}, replace: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/ui/close/months-store", () => ({
  useToday: () => today,
  useRun: () => async () => ({}),
  useMonthsBundle: <T,>(bundle: (s: LocalState) => T) =>
    loaded ? bundle(store.state) : null,
}));
vi.mock("@/ui/system/snackbar", () => ({
  useSnackbar: () => ({ show: () => {} }),
}));

const { ComingContent } = await import("./ahead-content");
const { MonthDetails } = await import("./month-details");
const { ForecastPocket } = await import("./forecast");
const html = () => renderToStaticMarkup(<ComingContent />);

beforeEach(() => {
  loaded = true;
});

describe("loading (WM8)", () => {
  it("holds still in the real pocket and says so only to a reader", () => {
    loaded = false;
    const out = html();
    expect(out).toContain("obj-pocket");
    expect(out.match(/role="status"/g)).toHaveLength(1);
    expect(out).toContain('<p class="sr-only" role="status">Chargement…</p>');
    expect(out).toMatch(/aria-hidden="true" data-skeleton=""/);
    expect(
      out.replace(/<p class="sr-only"[^>]*>[^<]*<\/p>/g, ""),
    ).not.toContain("Chargement");
  });
});

describe("the year (WM1, WM4, WM7, WM14, WM15, AP-12)", () => {
  it("labels the scrubber with the lock's words", () => {
    expect(html()).toContain(`aria-label="${OUTLOOK_COPY.linesMonth}"`);
  });

  it("titles its sections from OUTLOOK_COPY, without Plan's stylesheet", () => {
    const out = html();
    for (const title of [OUTLOOK_COPY.months, OUTLOOK_COPY.byLine])
      expect(out).toContain(`>${title}</h2>`);
    expect(out).not.toMatch(/plan-heading|plan-pocket|\[&amp;_\.plan-figure\]/);
  });

  it("draws its tickets in the strip every screen shares, to the screen's edges (FX-02)", () => {
    const out = html();
    expect(out).toContain(TICKET_STRIP);
    expect(out).toContain(TICKET_DATE);
  });

  it("keeps tabular figures to amounts: they widen the spaces of words (FX-15)", () => {
    for (const [cls] of html().matchAll(/class="[^"]*"/g))
      expect(cls).not.toMatch(/\btabular\b/);
  });

  it("draws the month level and its track in the month roles", () => {
    const out = html();
    expect(out).toContain("bg-month-level-track");
    expect(out).toMatch(/obj-level bg-month-level[" ]/);
    expect(out).not.toMatch(/bg-primary\/(8|18)/);
  });

  it("rules the line rows in the locks' rule colour", () => {
    expect(html()).toMatch(
      /data-line=""[^>]*border-rule|border-rule[^>]*data-line=""/,
    );
  });

  it("writes the planned amount as a regular pencil caption under the amount", () => {
    const out = html();
    const sur = out.match(/<span class="([^"]*)">sur /)?.[1] ?? "";
    expect(sur).toContain("text-object-caption");
    expect(sur).toContain("text-pencil");
  });

  it("ends a month with the shared end-of-month sentence", () => {
    const view = outlook(store.state, today);
    if (view.kind !== "plan") throw Error("empty");
    const text = html().replace(/<[^>]+>/g, "");
    const sentence = view.months.map(endOfMonthText).find(Boolean);
    expect(sentence).toBeTruthy();
    expect(text).toContain(sentence);
    expect(text).not.toContain("À la fin du mois ·");
  });
});

describe("what a press opens (actions round)", () => {
  const view = outlook(store.state, today);
  if (view.kind !== "plan") throw Error("empty");

  it("a line of Ligne par ligne opens in Plan, on the month shown (HZ-12)", () => {
    const row = view.timeline.rows.find((r) => r.lineId);
    if (!row) throw Error("no line of its own");
    expect(html()).toContain(
      `href="/plan?month=${view.timeline.now}&amp;line=${row.lineId}"`,
    );
  });

  it("the month's words name the list they open (HZ-17)", () => {
    expect(html()).toMatch(
      /<button[^>]*aria-haspopup="menu"[^>]*aria-label="Mois, [^"]+"/,
    );
  });

  it("each figure of a month opens on its lines, its sentence on the pots and loans (HZ-09, HZ-11)", () => {
    const [first] = view.months;
    if (!first) throw Error("no month");
    const at = (el: ReactNode) => renderToStaticMarkup(el);
    const out = at(
      <MonthDetails
        month={first}
        projections={view.projections}
        projection={view.projections[0]}
      />,
    );
    const figures = Object.values(first.lines).filter((l) => l.length).length;
    expect(out.match(/aria-expanded="false"/g)).toHaveLength(figures + 1);
    // The followed pot leads to its page.
    expect(out).toContain(`/accounts/pots/${view.projections[0]?.id}`);
    // Closed, none of the lines is there to be read.
    for (const line of first.lines.income) expect(out).not.toContain(line.id);
    const bare = {
      ...first,
      lines: { income: [], bill: [], spending: [], savings: [] },
    };
    expect(at(<MonthDetails month={bare} projections={[]} />)).not.toContain(
      "aria-expanded",
    );
  });
});

describe("wave V (v-web-polish)", () => {
  it("narrows Ligne par ligne below 350px as the lock does: 96px name, 84px amount, no first icon", () => {
    const out = html();
    expect(out).toContain(
      "max-slim:grid-cols-[minmax(0,6rem)_minmax(0,1fr)_minmax(5.25rem,max-content)]",
    );
    // The lock's amount column has no inner padding: 84px for the amount.
    expect(out).toMatch(/data-amount="" class="[^"]*max-slim:ps-0/);
    const line = out.slice(out.indexOf('data-line=""'));
    expect(line).toMatch(
      /^[\s\S]*?<span class="[^"]*max-slim:hidden[^"]*"[^>]*>/,
    );
    // The first icon of the row, not the expand chevron.
    expect(line.indexOf("max-slim:hidden")).toBeLessThan(
      line.indexOf("data-name"),
    );
  });

  it("at 200 % zoom (under 300px) stacks each name above its strip and amount, with no sideways scroll (D14.5)", () => {
    const out = html();
    const lines = out.slice(out.indexOf('id="lines"'));
    // D12's sideways scroll is gone.
    expect(lines).not.toContain("max-narrow:overflow-x-auto");
    expect(lines).not.toContain("max-narrow:min-w-72");
    // Two columns, strip then amount; the name takes the row above them.
    expect(lines).toContain("max-narrow:grid-cols-[minmax(0,1fr)_max-content]");
    const line = lines.slice(lines.indexOf('data-line=""'));
    expect(line).toMatch(
      /^[^>]*max-narrow:\[grid-row:var\(--stacked\)\/span_2\]/,
    );
    expect(line.slice(0, line.indexOf("data-name"))).toContain(
      "max-narrow:col-span-full",
    );
    // One scrubber still, the lock's name; under 300px its own track above
    // the rows, and each strip outlines the month it shows.
    expect([...lines.matchAll(/role="slider"/g)]).toHaveLength(1);
    const slider = lines.slice(lines.indexOf('role="slider"'));
    expect(slider.slice(0, slider.indexOf(">"))).toContain(
      "max-narrow:row-start-1",
    );
    expect([...lines.matchAll(/data-strip-month=""/g)].length).toBe(
      [...lines.matchAll(/data-line=""/g)].length,
    );
  });

  it("at 200 % zoom puts a Mois après mois bar's amount under its month", () => {
    // _Septembre_ was drawn over _787,35 €_ at 195px.
    const out = html();
    const bar = out.slice(out.indexOf('id="month-'));
    expect(bar).toMatch(
      /^id="month-[^"]*"[^>]*class="[^"]*max-narrow:flex-wrap/,
    );
    expect(bar).toMatch(/<span class="[^"]*max-narrow:basis-full/);
    expect(bar).toMatch(/<strong class="[^"]*max-narrow:ms-auto/);
  });

  it("never cuts a line's name, and keeps Ligne par ligne's two months on one row (FZ-02, FZ-03)", () => {
    const lines = html().slice(html().indexOf('id="lines"'));
    expect(lines).not.toContain("line-clamp");
    // Both months keep their year, as the lock (FY-08): the axis grows past
    // the strips into the amounts' empty column rather than cut one.
    expect(lines).not.toContain("axis:hidden");
    expect(lines).toMatch(
      /class="[^"]*min-w-max[^"]*"[^>]*><span[^>]*>[a-zéû]+\.? \d{4}<\/span><span[^>]*>[a-zéû]+\.? \d{4}<\/span>/,
    );
  });

  it("keeps a blank between the pocket axis' two months when they meet (200 % zoom)", () => {
    // At 195px _décembre_ and _décembre 2027_ ran together.
    expect(html()).toMatch(
      /<div aria-hidden="true" class="mt-1 flex justify-between gap-x-2 /,
    );
  });

  it("titles its sections in a text role, without an amount role's axes", () => {
    const headings = [...html().matchAll(/<h2 class="([^"]*)"/g)].map(
      (m) => m[1],
    );
    expect(headings.length).toBeGreaterThan(1);
    for (const c of headings) {
      expect(c).toContain("text-object-section-title");
      expect(c).not.toContain("amount");
    }
  });

  it("names each Mois après mois bar: month, then the planned margin or what's missing", () => {
    const view = outlook(store.state, today);
    if (view.kind !== "plan") throw Error("empty");
    const out = html();
    for (const m of view.months) {
      const said =
        m.margin < 0
          ? OUTLOOK_COPY.missingSpoken(spokenMoney(-m.margin))
          : OUTLOOK_COPY.plannedMargin(spokenMoney(m.margin));
      // Said as a person would (10-accessibility § Money), never the drawn
      // string: no euro sign, no grouping space, no comma.
      expect(said).not.toMatch(/€|,\d\d/);
      // Spoken from its own words (no aria-label: the drawn ones are hidden).
      const button = out.slice(out.indexOf(`id="month-${m.month}"`));
      expect(button).toMatch(
        new RegExp(
          `^[^>]*>\\s*<span class="sr-only">${formatMonth(m.month, "long")}, ${said}[,<]`,
        ),
      );
      expect(button.slice(0, button.indexOf("</button>"))).not.toContain(
        "aria-label",
      );
    }
  });

  it("sits in the locks' page: the month column, 1.3fr and 1fr columns 44px apart", () => {
    const out = html();
    expect(out).toContain("expanded:max-w-264");
    expect(out).not.toContain("max-w-324");
    expect(out).toContain(
      "expanded:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] expanded:gap-x-11",
    );
    expect(out).not.toContain("gap-x-[6%]");
  });
});

describe("the forecast pocket's × (WM6, RC11)", () => {
  const chart = {
    columns: [{ month: "2026-12" as MonthKey, value: 100, yellow: 0 }],
    amount: 100,
    label: "Fin décembre",
    note: "",
  };
  const pocket = (index: number | null) =>
    renderToStaticMarkup(
      <ForecastPocket chart={chart} index={index} onRead={() => {}} />,
    );

  it("leaves a reading with the kit's button named Revenir à tous les mois", () => {
    const out = pocket(0);
    expect(out).toContain(`aria-label="${OUTLOOK_COPY.backToAll}"`);
    expect(pocket(null)).not.toContain(OUTLOOK_COPY.backToAll);
  });

  it("sits at the top end, beside the label, which leaves it room", () => {
    const out = pocket(0);
    const label = out.indexOf(`>${chart.label}</p>`);
    const close = out.indexOf(`aria-label="${OUTLOOK_COPY.backToAll}"`);
    expect(label).toBeGreaterThan(-1);
    expect(close).toBeGreaterThan(label);
    expect(out).toMatch(/<p class="[^"]*\bpe-10\b[^"]*">Fin décembre<\/p>/);
    const start = out.lastIndexOf("<button", close);
    const button = out.slice(start, out.indexOf(">", close));
    expect(button).toMatch(/absolute! end-1 top-1/);
    // The kit's state layer (controls.state.layer), no motion of its own.
    expect(button).toMatch(/\bstate-layer\b/);
  });
});

describe("the folder (WM6, WM7, RC9, RC14)", () => {
  const dir = new URL(".", import.meta.url);
  const sources = readdirSync(dir)
    .filter((f) => /\.tsx$/.test(f) && !f.includes(".test."))
    .map((f) => ({ f, text: readFileSync(new URL(f, dir), "utf8") }));

  it("builds no raw input or select outside the kit's PickRow", () => {
    for (const { f, text } of sources) {
      const fields = text.match(/<(input|select)\b/g) ?? [];
      const picked = text.match(/<PickRow\b[^>]*>\s*<(input|select)\b/g) ?? [];
      expect(fields.length, f).toBe(picked.length);
    }
  });

  it("takes the shared words from OUTLOOK_COPY, keeping only the web's own", async () => {
    const { AHEAD_WEB_COPY } = await import("./copy");
    expect(Object.keys(AHEAD_WEB_COPY).sort()).toEqual(["loading", "undo"]);
  });

  it("writes no French text inline in JSX or string props", () => {
    const french = /[A-Za-zÀ-ÿ’]*[àâçéèêëîïôûùüÿœÀÉÈ’][A-Za-zÀ-ÿ’]*/;
    for (const { f, text } of sources) {
      const code = text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      const jsxText =
        code.match(/>\s*[^<>{}=;()]*[A-Za-zÀ-ÿ]{3,}[^<>{}]*</g) ?? [];
      const literals = code.match(/"[^"\n]*"|`[^`\n]*`/g) ?? [];
      const words = [...jsxText, ...literals].filter(
        (s) => french.test(s) || /^>\s*[A-Z][a-z]+ [a-z]/.test(s),
      );
      expect(words, f).toEqual([]);
    }
  });
});
