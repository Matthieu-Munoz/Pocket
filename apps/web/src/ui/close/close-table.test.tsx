// The close's table at compact and from medium (month-close.md § Web
// layout; Phase 7, audit questions 3 and 4).
import type { Id } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CloseTable } from "./close-table";
import type { CloseRowView, CloseTableView } from "./close-view";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: unknown;
  }) => (
    <a href={href} {...(rest as object)}>
      {children as never}
    </a>
  ),
}));

const electricite: CloseRowView = {
  lineId: "l1" as Id,
  name: "Électricité",
  real: "71,20 €",
  planned: "68 €",
  overTag: "+3,20 €",
  difference: "3,20 € de plus que prévu",
  over: true,
  icon: null,
  href: "/activity?line=l1",
  skipped: false,
  usual: null,
};

const table: CloseTableView = {
  kinds: [
    {
      kind: "bill",
      label: "Dépenses à date fixe",
      real: "1 191,68 €",
      planned: "1 188,48 €",
      shown: [electricite],
      hidden: [],
    } as never,
  ],
  unplanned: {
    label: "Hors plan",
    real: "52,40 €",
    planned: "rien de prévu",
    meta: "3 dépenses",
  },
  unplannedHref: "/activity",
  hiddenCount: 0,
  equation: { rows: [], spoken: "" },
};

const html = renderToStaticMarkup(<CloseTable table={table} />);
const row =
  /<tr[^>]*>(?:(?!<\/tr>)[\s\S])*Électricité(?:(?!<\/tr>)[\s\S])*<\/tr>/.exec(
    html,
  )?.[0];
const cells = (tr: string) =>
  [...tr.matchAll(/<(t[hd])[^>]*>((?:(?!<\/t[hd]>)[\s\S])*)<\/t[hd]>/g)].map(
    (m) => m[2] ?? "",
  );

describe("the over-plan tag sits under the line's name (audit question 4)", () => {
  it("is in the name's cell, not the Prévu cell, hidden from screen readers", () => {
    if (!row) throw new Error("no Électricité row");
    const [name, , planned] = cells(row);
    // From medium: under the name, not spoken.
    expect(name).toMatch(
      /<span aria-hidden="true" class="[^"]*\bmax-medium:hidden\b[^"]*">[\s\S]*\+3,20/,
    );
    // The Prévu cell holds one figure from medium; compact draws the tag
    // after _prévu 68 €_, under the name too.
    expect(planned).toMatch(
      /<span aria-hidden="true" class="medium:hidden">[\s\S]*\+3,20/,
    );
  });
});

describe("compact keeps one amount column, the real (audit question 3)", () => {
  it("a kind's planned figure moves under its name", () => {
    const kind =
      /<tr[^>]*>(?:(?!<\/tr>)[\s\S])*Dépenses à date fixe(?:(?!<\/tr>)[\s\S])*<\/tr>/.exec(
        html,
      )?.[0];
    if (!kind) throw new Error("no Dépenses à date fixe row");
    const planned = /<td class="([^"]*)">(?:(?!<\/td>)[\s\S])*1 188,48/.exec(
      kind,
    );
    expect(planned?.[1]).toContain("max-medium:basis-full");
  });

  it("a line's words go under its planned figure, not beside it", () => {
    if (!row) throw new Error("no Électricité row");
    expect(row).toContain("max-medium:flex-col");
    expect(row).not.toContain("max-medium:justify-between");
  });
});

describe("CloseTable: a kind's totals outweigh its lines (audit C2)", () => {
  it("draws the kind's and Hors plan's amounts as totals, the lines a step smaller", () => {
    expect(html).toMatch(
      /class="[^"]*text-amount-body font-semibold[^"]*"[^>]*>1 191,68 €/,
    );
    expect(html).toMatch(
      /class="[^"]*text-amount-body font-semibold[^"]*"[^>]*>1 188,48 €/,
    );
    expect(html).toMatch(
      /class="[^"]*text-amount-body font-semibold[^"]*"[^>]*>52,40 €/,
    );
    expect(html).toMatch(/class="[^"]*text-amount-small[^"]*"[^>]*>71,20 €/);
  });
});
