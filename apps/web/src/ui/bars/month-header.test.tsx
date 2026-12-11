import type { IsoDate, MonthKey, MonthStartRule } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MonthCapsule } from "./month-capsule";
import {
  HomeHeader,
  type MonthNav,
  PageMonthHeader,
  TitleHeader,
} from "./month-header";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push() {} }),
  usePathname: () => "/",
}));
const online = vi.hoisted(() => ({ value: true }));
vi.mock("@/ui/pocket/use-online", () => ({ useOnline: () => online.value }));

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
  it("makes the month heading the page's h1, a button that opens the month list", () => {
    const html = home();
    expect(html).toMatch(
      /<h1[^>]*><span[^>]*><button[^>]*aria-haspopup="listbox"/,
    );
    expect(headingButton(html)).toContain(
      'aria-label="Décembre, du 5 décembre au 4 janvier, en cours. Choisir un mois."',
    );
  });

  it("is 66px at rest, 56px once scrolled, sticky below 600px", () => {
    const html = home();
    expect(html).toMatch(/<header class="[^"]*min-h-month-header/);
    expect(html).toContain("max-medium:data-compact:min-h-top-app-bar-compact");
    expect(html).toMatch(/<header class="[^"]*sticky top-0/);
    expect(html).toContain("medium:static");
  });

  it("sets the name in headlineSmall, titleLarge once scrolled, headlineLarge from medium", () => {
    const html = home();
    expect(html).toContain("text-headline-small");
    expect(html).toContain("max-medium:group-data-compact/mh:text-title-large");
    expect(html).toContain("medium:text-headline-large");
  });

  it("shows the range under the name, hidden once scrolled", () => {
    const html = home();
    expect(html).toMatch(
      /max-medium:group-data-compact\/mh:hidden[^>]*>5 déc\. → 4 janv\./,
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
      /<\/button><span aria-hidden="true"[^>]*>5 déc\. → 4 janv\./,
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

  it("marks the current month with the highlighter swipe, no dot", () => {
    const html = home();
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
    expect(html).toContain("5 déc. → 4 janv. · hors ligne");
    expect(headingButton(html)).toContain(
      "en cours, hors ligne. Choisir un mois.",
    );
  });

  it("notes a future month as the first line of the content", () => {
    expect(home({ month: m("2027-01") })).toContain(
      "Mois à venir : seulement le plan.",
    );
  });
});

describe("PageMonthHeader (bars spec § Header, Activité and Plan)", () => {
  const page = (over: Partial<MonthNav> = {}) =>
    renderToStaticMarkup(
      <PageMonthHeader
        title="Activité"
        nav={nav({
          hrefFor: (month) =>
            month === "2026-12" ? "/activity" : `/activity?month=${month}`,
          ...over,
        })}
      />,
    );

  it("keeps the title as the h1, in headlineSmall (headlineLarge from medium), with no swipe", () => {
    const html = page();
    expect(html).toMatch(
      /<h1 class="[^"]*text-headline-small[^"]*medium:text-headline-large[^"]*">Activité<\/h1>/,
    );
    expect(html).not.toContain("title-swipe");
  });

  it("gives the title row 56px and a sticky month strip under it, 54px minimum, wrapping", () => {
    const html = page();
    expect(html).toMatch(/class="title-row[^"]*h-top-app-bar-compact/);
    expect(html).toMatch(
      /class="month-header[^"]*sticky top-0[^"]*min-h-month-strip[^"]*flex-wrap/,
    );
  });

  it("sets the strip's name in titleMedium, titleLarge from medium", () => {
    const html = page();
    expect(html).toContain("text-title-medium");
    expect(html).toContain("medium:text-title-large");
  });

  it("ends the month row with « Revenir à décembre » from medium while away, and shows the accessory below", () => {
    // Now: no button, and the accessory only as its hidden, inert self.
    expect(page()).not.toContain('medium:inline-flex"><a');
    expect(page()).not.toContain("data-back-to-now");
    const away = page({ month: m("2026-11") });
    expect(away).toMatch(
      /<span class="hidden medium:inline-flex"><a[^>]*href="\/activity"[^>]*>.*?Revenir à décembre/,
    );
    expect(away).toMatch(/<a[^>]*data-back-to-now[^>]*href="\/activity"/);
  });

  it("links Modifié après clôture to the operations added after the close (wave 5d)", () => {
    const html = page({
      month: m("2026-11"),
      closed: true,
      lateChange: -1200 as never,
    });
    expect(html).toMatch(
      /<a[^>]*href="\/activity\?month=2026-11&amp;afterClose=1"[^>]*>(<[^>]*>[^<]*)*?Modifié après clôture/,
    );
  });

  it("drops the strip when there is no month (Activité while searching)", () => {
    const html = renderToStaticMarkup(<PageMonthHeader title="Activité" />);
    expect(html).toContain(">Activité</h1>");
    expect(html).not.toContain("month-header");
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
    ).toContain(">Soldes au 10 déc. · hors ligne<");
  });
});

describe("MonthCapsule (bars spec § Month capsule)", () => {
  const html = renderToStaticMarkup(
    <MonthCapsule prev={m("2026-11")} next={null} onChange={() => {}} />,
  );

  it("is a 40px pill on pocket.object with an outlineVariant border", () => {
    expect(html).toMatch(
      /class="[^"]*h-month-capsule[^"]*rounded-full[^"]*border[^"]*border-outline-variant[^"]*bg-object/,
    );
  });

  it("holds two 44×38 targets, extended to 48 by the hit slop, around a 1×20 divider", () => {
    expect(
      html.match(/w-month-capsule-button-width h-month-capsule-button-height/g),
    ).toHaveLength(2);
    expect(html.match(/touch-target/g)?.length).toBeGreaterThanOrEqual(2);
    expect(html).toContain("h-5 w-px bg-outline-variant");
  });

  it("disables the chevron at the end of the range", () => {
    expect(html).toMatch(
      /<button[^>]*disabled=""[^>]*aria-label="Mois suivant"/,
    );
  });
});
