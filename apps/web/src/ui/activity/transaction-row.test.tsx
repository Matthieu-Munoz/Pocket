// Activity's rows (audit V4): a meta goes to a second line, then wraps,
// before it is cut.
import type { Cents } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { RowView } from "./rows";
import { TransactionRow } from "./transaction-row";

const html = renderToStaticMarkup(
  <TransactionRow
    view={
      {
        avatar: { kind: "unplanned" },
        primary: "Courses",
        secondary: [
          { text: "Carte titres-restaurant" },
          { text: "automatique", icon: "bolt" },
        ],
        amount: { cents: 2200 as Cents, sign: "spending", neutral: false },
        label: "Courses, 22 euros.",
      } as unknown as RowView
    }
  />,
);

describe("TransactionRow (audit V4)", () => {
  it("lets the meta go under the name, on two lines if it must", () => {
    expect(html).toMatch(/class="[^"]*flex-wrap[^"]*"/);
    const meta = /<span class="([^"]*)" data-meta/.exec(html)?.[1] ?? "";
    expect(meta).toContain("block");
    expect(meta).not.toContain("whitespace-nowrap");
    expect(html).not.toContain(" h-touch-target");
    expect(html).toContain("min-h-touch-target");
  });

  it("does not give automatic entries a yellow highlight", () => {
    expect(html).toContain("automatique");
    expect(html).not.toContain("bg-highlight");
  });
});
