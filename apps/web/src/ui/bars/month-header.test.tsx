import type { IsoDate, MonthKey, MonthStartRule } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ClosedMonthNote } from "./closed-month-note";
import { HomeHeader, type MonthNav } from "./month-header";
import { MonthHeaderSkeleton } from "./month-header-skeleton";
import { MonthHeading } from "./month-heading";
import { TitleHeader } from "./title-header";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push() {} }),
  usePathname: () => "/",
}));
const online = vi.hoisted(() => ({ value: true }));
vi.mock("@/ui/pocket/use-online", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/ui/pocket/use-online")>()),
  useOnline: () => online.value,
}));

const m = (s: string) => s as MonthKey;
const FIFTH: MonthStartRule[] = [{ fromMonth: m("2026-07"), startDay: 5 }];
const TODAY = "2026-12-10" as IsoDate;

const nav = (over: Partial<MonthNav> = {}): MonthNav => ({
  month: m("2026-12"),
  current: m("2026-12"),
  today: TODAY,
  rules: FIFTH,
  min: m("2026-07"),
  max: m("2027-12"),
  hrefFor: (month) => (month === "2026-12" ? "/" : `/?month=${month}`),
  ...over,
});

const home = (over: Partial<MonthNav> = {}) =>
  renderToStaticMarkup(<HomeHeader nav={nav(over)} />);

/** The month heading button's opening tag. */
const headingButton = (html: string) =>
  /<button[^>]*aria-haspopup="listbox"[^>]*>/.exec(html)?.[0] ?? "";

beforeEach(() => {
  online.value = true;
});

describe("HomeHeader (bars spec § Header, Accueil)", () => {
  it("keeps the link to late entries on Plan and leaves Home's own summary alone", () => {
    const changed = nav({
      month: m("2026-11"),
      closed: true,
      lateChange: -1200 as never,
    });
    const plan = renderToStaticMarkup(
      <HomeHeader nav={changed} showMonthNote />,
    );
    expect(plan).toContain('href="/activity?month=2026-11&amp;afterClose=1"');
    expect(home(changed)).not.toContain("afterClose=1");
  });

  it("makes the month heading the page's h1, a button that opens the month list", () => {
    const html = home();
    expect(html).toMatch(
      /<h1[^>]*>(?:<span[^>]*>){2}<button[^>]*aria-haspopup="listbox"/,
    );
    expect(headingButton(html)).toContain(
      'aria-label="Décembre, du 5 décembre au 4 janvier, en cours. Choisir un mois."',
    );
  });

  it("is 66px at rest, 58px once scrolled, sticky below 600px", () => {
    const html = home();
    expect(html).toMatch(/<header class="[^"]*min-h-month-header/);
    expect(html).toContain(
      "max-medium:data-compact:min-h-month-header-compact",
    );
    expect(html).toMatch(/<header class="[^"]*sticky top-0/);
    expect(html).toContain("medium:static");
  });

  it("sets the name in headlineSmall, 21/26 once scrolled, headlineLarge from medium", () => {
    const html = home();
    expect(html).toContain("text-headline-small");
    expect(html).toContain(
      "max-medium:group-data-compact/mh:text-headline-small-compact",
    );
    expect(html).toContain("medium:text-headline-large");
  });

  it("shows the range under the name, hidden once scrolled", () => {
    const html = home();
    expect(html).toMatch(
      // `.month-range` closes its height under data-compact (globals.css).
      /month-range[^>]*><span aria-hidden="true"[^>]*>5 déc\. → 4 janv\./,
    );
  });

  it("keeps the short range out of the labelled button (axe label-content-name-mismatch)", () => {
    const html = home();
    const button = html.slice(
      html.indexOf('<button type="button" aria-haspopup="listbox"'),
    );
    const inside = button.slice(0, button.indexOf("</button>"));
    expect(inside).toContain("Décembre");
    expect(inside).not.toContain("5 déc.");
    expect(html).toMatch(
      /<\/button><span class="[^"]*month-range[^>]*><span aria-hidden="true"[^>]*>5 déc\. → 4 janv\./,
    );
  });

  it("has the capsule, then the actions", () => {
    const html = renderToStaticMarkup(
      <HomeHeader
        nav={nav()}
        actions={<a aria-label="Réglages" href="/settings" />}
      />,
    );
    expect(html).toContain('aria-label="Mois précédent"');
    expect(html).toContain('aria-label="Mois suivant"');
    expect(html.indexOf("Mois suivant")).toBeLessThan(
      html.indexOf('aria-label="Réglages"'),
    );
  });

  it("leaves the highlighter to the hero: the current month's name has no swipe on Accueil (M5)", () => {
    expect(home()).not.toContain("month-swipe");
  });

  it("marks the current month with the highlighter swipe on Activité and Plan, no dot", () => {
    const html = renderToStaticMarkup(
      <MonthHeading nav={nav()} variant="strip" />,
    );
    expect(html).toMatch(/month-swipe[^>]*>Décembre</);
    expect(html).not.toContain("size-status-dot");
  });

  it("checks a closed month with a filled task_alt in ink", () => {
    const html = home({ month: m("2026-10"), closed: true });
    expect(html).toMatch(
      />Octobre<\/span><span[^>]*class="[^"]*text-ink[^"]*"[^>]*>task_alt</,
    );
    expect(headingButton(html)).toContain("clôturé. Choisir un mois.");
  });

  it("writes a future month in pencil and says « à venir »", () => {
    const html = home({ month: m("2027-01") });
    expect(html).toMatch(/month-pencil[^>]*>Janvier 2027</);
    expect(headingButton(html)).toContain("à venir. Choisir un mois.");
  });

  it("shows the back-to-now accessory only away from the current month", () => {
    expect(home()).not.toContain("data-back-to-now");
    // On the current month it stays mounted, hidden and inert, so it can
    // leave with the same fade and 10px it came in with.
    expect(home()).toMatch(
      /<a aria-hidden="true" inert="" tabindex="-1"[^>]*pocket-accessory/,
    );
    const away = home({ month: m("2026-11") });
    expect(away).toMatch(/<a[^>]*data-back-to-now[^>]*href="\/"/);
    expect(away).toContain("Revenir à décembre");
  });

  it("adds « · hors ligne » to the range line and the spoken label offline", () => {
    online.value = false;
    const html = home();
    expect(html.replace(/<[^>]*>/g, "")).toContain(
      "5 déc. → 4 janv. · hors ligne",
    );
    expect(headingButton(html)).toContain(
      "en cours, hors ligne. Choisir un mois.",
    );
  });

  // The range hides with the header compacted, and the sync words with it
  // (system-components § The quiet header, everywhere).
  it("keeps the sync icon beside the name once scrolled, the words in the spoken name", () => {
    online.value = false;
    const html = home();
    expect(html).toMatch(
      />Décembre<\/span><span class="hidden [^"]*max-medium:group-data-compact\/mh:inline-flex[^"]*"><span [^>]*aria-hidden="true"[^>]*>cloud_off</,
    );
    expect(headingButton(html)).toContain("hors ligne. Choisir un mois.");
    online.value = true;
    expect(home()).not.toContain("cloud_off");
  });

  it("has no second sync icon on the strip, whose range never hides", () => {
    online.value = false;
    const html = renderToStaticMarkup(
      <MonthHeading nav={nav()} variant="strip" />,
    );
    expect(html).toContain("hors ligne");
    expect(html).not.toContain("cloud_off");
  });

  it("has no note: Home's pocket says what month it is", () => {
    expect(home({ month: m("2027-01") })).not.toContain("seulement");
  });
});

describe("the header at 360 (WT1, bars spec § Header)", () => {
  it("keeps one row down to the narrow container (300px), so 340px at 100 % text stays one row", () => {
    const html = home();
    expect(html).not.toContain("@max-[22rem]");
    expect(html).toContain("@max-narrow:grid-cols-[minmax(0,1fr)_auto]");
    expect(html).toContain("@max-narrow:row-start-2");
  });
});

describe("ClosedMonthNote (RW11, RC23)", () => {
  const note = renderToStaticMarkup(
    <ClosedMonthNote
      href="/activity?month=2026-11&afterClose=1"
      text="Modifié après clôture : −12 €"
    />,
  );
  it("is one link with the icon and the words, and a 48dp target", () => {
    expect(note).toMatch(
      /<a [^>]*href="\/activity\?month=2026-11&amp;afterClose=1"/,
    );
    expect(note).toContain("touch-target");
    expect(note).toContain("edit_calendar");
    expect(note).toContain("Modifié après clôture");
  });
  it("leaves the focus ring to the page's (RC2)", () => {
    expect(note).not.toContain("outline-none");
    expect(note).not.toContain("focus-visible:outline");
  });
  it("the month header's late note is this link", () => {
    const changed = nav({
      month: m("2026-11"),
      closed: true,
      lateChange: -1200 as never,
    });
    const plan = renderToStaticMarkup(
      <HomeHeader nav={changed} showMonthNote />,
    );
    expect(plan).toMatch(/<a [^>]*class="[^"]*touch-target[^"]*"[^>]*>/);
  });
});

describe("MonthHeaderSkeleton (WS-11, RC12)", () => {
  const html = renderToStaticMarkup(
    <MonthHeaderSkeleton month={m("2026-12")} actions={[{}, { wide: true }]} />,
  );
  it("is the real header row, with the month's name from the first frame", () => {
    expect(html).toMatch(
      /^<header class="month-header [^"]*min-h-month-header/,
    );
    expect(html).toMatch(/<h1[^>]*>.*Décembre.*<\/h1>/);
    expect(html).toContain("text-headline-small");
  });
  it("holds the capsule's two keys and the actions as quiet blocks", () => {
    expect(html.match(/w-month-capsule-button-width/g)).toHaveLength(2);
    expect(html.match(/data-action-block/g)).toHaveLength(2);
    expect(html).not.toContain("<button");
  });
});

describe("TitleHeader (bars spec § Header, Comptes)", () => {
  it("puts « Soldes au 10 déc. » under the title, with « · hors ligne » offline", () => {
    const html = renderToStaticMarkup(
      <TitleHeader title="Comptes" subtitle="Soldes au 10 déc." />,
    );
    expect(html).toMatch(/<h1[^>]*>Comptes<\/h1>/);
    expect(html).toContain(">Soldes au 10 déc.<");
    expect(html).toMatch(/min-h-month-header/);
    online.value = false;
    expect(
      renderToStaticMarkup(
        <TitleHeader title="Comptes" subtitle="Soldes au 10 déc." />,
      ),
    ).toContain(
      '>Soldes au 10 déc.</span><span class="m-fade shrink-0 whitespace-pre"> · hors ligne</span></p>',
    );
  });
});
