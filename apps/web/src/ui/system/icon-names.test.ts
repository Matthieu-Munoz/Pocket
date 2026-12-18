import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ICON_NAMES, materialSymbolsHref } from "./icon-names";
import subset from "./material-symbols/subset.json";

describe("materialSymbolsHref", () => {
  it("lists every icon once, sorted, as Google Fonts requires", () => {
    const href = materialSymbolsHref(["home", "add", "home"]);
    expect(href).toContain("icon_names=add,home&");
    expect(href).toContain("Material+Symbols+Rounded:opsz,wght,FILL,GRAD@");
  });

  it("stays inside the font's axis ranges (opsz starts at 20, or Google answers 400)", () => {
    expect(materialSymbolsHref(["add"])).toContain(
      "@20..48,400..500,0..1,-25..0&",
    );
  });

  it("has the second action's icon (07-iconography: _Tester un achat_)", () => {
    expect(ICON_NAMES).toContain("shopping_bag");
  });

  it("has the polish round's glyphs: Wave B's split, groups, archive, kit and keys", () => {
    for (const name of [
      "call_split",
      "umbrella",
      "category",
      "inventory_2",
      "print",
      "shield",
      "calendar_view_month",
    ])
      expect(ICON_NAMES, name).toContain(name);
  });

  it("has no duplicate in the app's list", () => {
    expect(new Set(ICON_NAMES).size).toBe(ICON_NAMES.length);
  });
});

// The font is this site's own file (ledger S6): no page reaches Google
// Fonts. A glyph added to ICON_NAMES needs the subset fetched again
// (`node src/ui/system/material-symbols/fetch.mjs`), or it renders as its
// name: this pins the file to the list.
describe("the self-hosted Material Symbols subset (S6)", () => {
  it("was fetched for exactly the app's icons", () => {
    expect(subset.href).toBe(materialSymbolsHref());
  });

  it("is a WOFF2 file", () => {
    const file = readFileSync(
      new URL(
        "./material-symbols/material-symbols-rounded.woff2",
        import.meta.url,
      ),
    );
    expect(file.subarray(0, 4).toString("latin1")).toBe("wOF2");
  });
});
