import {
  type Cents,
  type IsoDate,
  type MonthKey,
  type MonthStartRule,
  NBSP,
} from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { MonthSwitcher, type MonthSwitcherProps } from "./month-switcher";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {} }) }));

const m = (s: string) => s as MonthKey;
const FIFTH: MonthStartRule[] = [{ fromMonth: m("2026-07"), startDay: 5 }];
const TODAY = "2026-12-10" as IsoDate;

const render = (props: Partial<MonthSwitcherProps> = {}) =>
  renderToStaticMarkup(
    <MonthSwitcher
      month={m("2026-12")}
      current={m("2026-12")}
      min={m("2026-07")}
      max={m("2027-12")}
      onChange={() => {}}
      {...props}
    />,
  );

/** The title button's opening tag. */
const titleButton = (html: string) =>
  /<button[^>]*aria-haspopup="listbox"[^>]*>/.exec(html)?.[0] ?? "";

describe("MonthSwitcher", () => {
  it("sets the month name in headlineLarge on web page headers, titleLarge in the compact bar", () => {
    expect(render()).toMatch(
      /<div class="[^"]*text-title-large medium:text-headline-large/,
    );
  });

  it("never puts the month list's dialog inside a <p>", () => {
    expect(render({ today: TODAY, rules: FIFTH })).not.toMatch(
      /<p[^>]*>(?:(?!<\/p>)[\s\S])*<dialog/,
    );
  });

  it("keeps its earlier props: without today and rules, the title is not a button", () => {
    const html = render();
    expect(titleButton(html)).toBe("");
    expect(html).toContain("Décembre, en cours");
  });
});

describe("MonthSwitcher with today and rules (pocket-components § Month switcher)", () => {
  const html = render({ today: TODAY, rules: FIFTH });

  it("makes the title a button that opens the month list", () => {
    const button = titleButton(html);
    expect(button).not.toBe("");
    expect(button).toContain('aria-expanded="false"');
    expect(html).toMatch(/expand_more/);
  });

  it("speaks the title button as the book says, ending with « Choisir un mois. »", () => {
    expect(titleButton(html)).toContain(
      'aria-label="Décembre, du 5 décembre au 4 janvier, en cours. Choisir un mois."',
    );
  });

  it("shows the budget month's dates from the rules, with no range prop", () => {
    expect(html).toContain("5 déc. → 4 janv.");
  });

  it("puts the month list behind the button: a listbox titled « Choisir un mois », newest first", () => {
    expect(html).toContain('role="listbox"');
    expect(html).toMatch(/<h2[^>]*>Choisir un mois<\/h2>/);
    const titles = [
      ...html.matchAll(/role="option"[^>]*aria-label="([^",]+)/g),
    ].map((match) => match[1]);
    expect(titles.slice(0, 2)).toEqual(["Décembre 2027", "Novembre 2027"]);
    expect(titles.at(-1)).toBe("Juillet");
  });

  it("selects the shown month in the list", () => {
    expect(html).toMatch(
      /role="option"[^>]*aria-selected="true"[^>]*aria-label="Décembre, du 5 décembre/,
    );
  });

  it("notes a future month under the dates: « Mois à venir : seulement le plan. »", () => {
    const future = render({ month: m("2027-02"), today: TODAY, rules: FIFTH });
    expect(future).toContain(`Mois à venir${NBSP}: seulement le plan.`);
    expect(html).not.toContain("Mois à venir");
  });

  it("notes a closed month changed after closing, with edit_calendar", () => {
    const late = render({
      month: m("2026-11"),
      today: TODAY,
      rules: FIFTH,
      closed: true,
      lateChange: -1200 as Cents,
    });
    expect(late).toContain(`Modifié après clôture${NBSP}: −12${NBSP}€`);
    expect(late).toContain("edit_calendar");
    expect(titleButton(late)).toContain(
      `clôturé, modifié après clôture${NBSP}: moins 12 euros. Choisir un mois.`,
    );
  });

  it("pins « Revenir à ce mois-ci » above the rows only away from the current month", () => {
    expect(html).not.toContain("Revenir à ce mois-ci");
    const away = render({ month: m("2026-10"), today: TODAY, rules: FIFTH });
    expect(away).toMatch(/Revenir à ce mois-ci[\s\S]*role="listbox"/);
  });

  it("shows the closed months it is told about, with « Clôturé »", () => {
    const withClosed = render({
      today: TODAY,
      rules: FIFTH,
      closedMonths: [m("2026-10"), m("2026-11")],
    });
    expect(withClosed.match(/>Clôturé</g)).toHaveLength(2);
  });

  it("marks the current month's name in the list with the highlighter", () => {
    expect(html).toMatch(
      /role="option"[^>]*aria-label="Décembre, du 5 décembre[^"]*"[^>]*>(?:(?!role="option")[\s\S])*?bg-highlight[^"]*"[^>]*>Décembre</,
    );
    // The switcher's title and that one row, no other month.
    expect(html.match(/bg-highlight/g)).toHaveLength(2);
  });
});
