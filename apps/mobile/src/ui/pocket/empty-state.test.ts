import { describe, expect, it } from "vitest";
import { emptyStateLook } from "./empty-state";

describe("emptyStateLook (pocket-components § Empty state, Variants)", () => {
  it("screen: the pocket, a centered headlineSmall heading in onSurface", () => {
    expect(emptyStateLook("screen")).toEqual({
      pocket: true,
      role: "headlineSmall",
      color: "onSurface",
      align: "center",
      heading: true,
    });
  });

  it("section: the sentence only, bodyMedium onSurfaceVariant, start aligned, no pocket", () => {
    expect(emptyStateLook("section")).toEqual({
      pocket: false,
      role: "bodyMedium",
      color: "onSurfaceVariant",
      align: "left",
      heading: false,
    });
  });
});
