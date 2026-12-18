// A selected row's track (G-23): the selection's fill is the track's own
// grey in the light theme, so on a selected row the track is `surface`.
import type { PotWithBalance } from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { potItem } from "./accounts-view";
import { NestedPotRow } from "./parts";
import { seedAccountsData } from "./seed-data.testing";

const TRACK = /h-progress-bar[^"]*/g;
const tracks = (html: string) => html.match(TRACK) ?? [];

describe("a selected row's progress track (G-23)", () => {
  const data = seedAccountsData();
  const pot = potItem(
    data.pots.find((p) => p.id === exampleIds.pots.voyage) as PotWithBalance,
    data,
  );
  it("uses surface when selected and its usual fill otherwise", () => {
    const row = (selected: boolean) => (
      <NestedPotRow item={pot} selected={selected} />
    );
    const on = tracks(renderToStaticMarkup(row(true)));
    const off = tracks(renderToStaticMarkup(row(false)));
    expect(on).toHaveLength(1);
    expect(on[0]).toMatch(/\bbg-surface( |$)/);
    expect(off).toHaveLength(1);
    expect(off[0]).toContain("bg-surface-container-high");
  });
});
