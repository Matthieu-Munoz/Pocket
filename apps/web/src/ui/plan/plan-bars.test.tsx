import type { Group } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BudgetBar, plainClick } from "./plan-bars";

const group = {
  id: "g",
  name: "Sorties",
  color: "abricot",
  icon: "local_bar",
} as unknown as Group;

describe("BudgetBar's icon (D14.6)", () => {
  it("the group's when no icon is given (a group's own bar)", () => {
    const html = renderToStaticMarkup(
      <BudgetBar group={group} name="Sorties" amount={100} ratio={1} />,
    );
    expect(html).toContain(">local_bar<");
  });
  it("a line's own icon, on its group's colour", () => {
    const html = renderToStaticMarkup(
      <BudgetBar
        group={group}
        icon="movie"
        name="Cinéma"
        amount={100}
        ratio={1}
      />,
    );
    expect(html).toContain(">movie<");
    expect(html).not.toContain(">local_bar<");
  });
});

describe("a bar with an address (PL-23)", () => {
  const bar = (href?: string) =>
    renderToStaticMarkup(
      <BudgetBar
        group={group}
        name="Sorties"
        amount={100}
        ratio={1}
        href={href}
      />,
    );

  it("is a link, a button without one, and looks the same", () => {
    expect(bar("/plan?line=l")).toMatch(/^<a href="\/plan\?line=l"/);
    expect(bar()).toMatch(/^<button type="button"/);
    const drawn = (html: string) =>
      html.replace(
        /^<a href="[^"]*" data-asks-itself=""|^<button type="button"/,
        "",
      );
    expect(drawn(bar("/plan?line=l")).replace(/a>$/, "")).toBe(
      drawn(bar()).replace(/button>$/, ""),
    );
  });

  it("leaves Cmd, Ctrl, Shift, Alt and the middle button to the browser", () => {
    const click = (init: object) =>
      plainClick({
        button: 0,
        metaKey: false,
        ctrlKey: false,
        shiftKey: false,
        altKey: false,
        ...init,
      } as Parameters<typeof plainClick>[0]);
    expect(click({})).toBe(true);
    for (const init of [
      { metaKey: true },
      { ctrlKey: true },
      { shiftKey: true },
      { altKey: true },
      { button: 1 },
    ])
      expect(click(init)).toBe(false);
  });
});
