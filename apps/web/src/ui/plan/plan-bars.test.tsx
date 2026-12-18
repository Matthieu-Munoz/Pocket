import type { Group } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BudgetBar } from "./plan-bars";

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
