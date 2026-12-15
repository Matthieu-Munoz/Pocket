// A selected row's track (G-23): the selection's fill is the track's own
// grey in the light theme, so on a selected row the track is `surface`.
import type { PotWithBalance } from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { type LoanItem, loanItem, potItem } from "./accounts-view";
import { LoanRow, NestedPotRow } from "./parts";
import { seedAccountsData } from "./seed-data";

const TRACK = /h-progress-bar[^"]*/g;
const tracks = (html: string) => html.match(TRACK) ?? [];

describe("a selected row's progress track (G-23)", () => {
  const data = seedAccountsData();
  const loan = data.accounts
    .filter((a) => a.kind === "loan")
    .map((a) => loanItem(a, data))[0] as LoanItem;
  const pot = potItem(
    data.pots.find((p) => p.id === exampleIds.pots.voyage) as PotWithBalance,
    data,
  );
  it.each([
    ["a loan", (s: boolean) => <LoanRow item={loan} selected={s} />],
    ["a pot", (s: boolean) => <NestedPotRow item={pot} selected={s} />],
  ])("%s: `surface` when selected, its usual fill otherwise", (_, row) => {
    const on = tracks(renderToStaticMarkup(row(true)));
    const off = tracks(renderToStaticMarkup(row(false)));
    expect(on).toHaveLength(1);
    expect(on[0]).toMatch(/\bbg-surface( |$)/);
    expect(off).toHaveLength(1);
    expect(off[0]).toContain("bg-surface-container-high");
  });
});
