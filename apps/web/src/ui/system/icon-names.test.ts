import { describe, expect, it } from "vitest";
import { ICON_NAMES, materialSymbolsHref } from "./icon-names";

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

  it("has no duplicate in the app's list", () => {
    expect(new Set(ICON_NAMES).size).toBe(ICON_NAMES.length);
  });
});
