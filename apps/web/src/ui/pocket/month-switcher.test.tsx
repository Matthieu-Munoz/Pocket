import type { MonthKey } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MonthSwitcher } from "./month-switcher";

describe("MonthSwitcher", () => {
  const html = renderToStaticMarkup(
    <MonthSwitcher
      month={"2026-12" as MonthKey}
      current={"2026-12" as MonthKey}
      min={"2026-07" as MonthKey}
      max={"2027-12" as MonthKey}
      onChange={() => {}}
    />,
  );

  it("sets the month name in headlineLarge on web page headers, titleLarge in the compact bar", () => {
    expect(html).toMatch(
      /<p class="[^"]*text-title-large min-\[600px\]:text-headline-large/,
    );
  });
});
