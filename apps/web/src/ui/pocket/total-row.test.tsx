import type { Cents } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { CollapsingTotalRow } from "./total-row";

it("keeps the subtotal and its spoken label still when the heading discloses", () => {
  const at = (expanded: boolean) =>
    renderToStaticMarkup(
      <CollapsingTotalRow
        heading="h3"
        label="Courses"
        spoken="Courses, 120 euros"
        amount={12000 as Cents}
        expanded={expanded}
        onToggle={() => {}}
      />,
    );
  const closed = at(false);
  const open = at(true);
  expect(open).toContain("motion-safe:transition-transform");
  expect(open).toContain("Courses, 120 euros");
  expect(open).toContain("rotate-180");
  expect(
    open
      .replace('aria-expanded="true"', 'aria-expanded="false"')
      .replace(" rotate-180", ""),
  ).toBe(closed);
});
