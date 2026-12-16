// The Icon draws Material Symbols from the font by code point (Phase 4, Task
// PF4: `SymbolView` drew nothing for a frame or more after every mount, so
// Plan's group icons, chevrons and ⋮ blinked on a month switch). The table
// must hold every symbol the sources name, at the catalog's code point.
import { readFileSync } from "node:fs";
import { GROUP_ICONS } from "@pocket/shared";
import { describe, expect, it } from "vitest";
// A plain .mjs helper, shared with the generator script.
import { namedSymbols } from "../../../scripts/symbol-scan.mjs";
import { SYMBOL_POINTS } from "./symbol-points";

const mobile = decodeURIComponent(
  new URL("../../../", import.meta.url).pathname,
);
const catalog = JSON.parse(
  readFileSync(
    `${mobile}node_modules/expo-symbols/src/android/symbols.json`,
    "utf8",
  ),
) as Record<string, number>;

describe("the symbol code points", () => {
  it("are the catalog's", () => {
    for (const [name, point] of Object.entries(SYMBOL_POINTS))
      expect([name, point]).toEqual([name, catalog[name]]);
  });

  it("cover every symbol the sources name (else: node apps/mobile/scripts/symbol-points.mjs)", () => {
    const named = namedSymbols(mobile, catalog) as string[];
    expect(named.filter((n) => !(n in SYMBOL_POINTS))).toEqual([]);
  });

  it("cover the group icons, the chevrons, ⋮ and _Tester un achat_", () => {
    for (const icon of [
      ...GROUP_ICONS,
      "chevron_right",
      "more_vert",
      "shopping_bag",
    ])
      expect(SYMBOL_POINTS[icon], icon).toBeTypeOf("number");
  });
});
