import { describe, expect, it } from "vitest";
import { lineIcon } from "./line-icon";

describe("lineIcon (D14.6)", () => {
  it("is the line's own icon, else its group's", () => {
    expect(lineIcon({ icon: "bolt" }, { icon: "cottage" })).toBe("bolt");
    expect(lineIcon({ icon: null }, { icon: "cottage" })).toBe("cottage");
    expect(lineIcon({}, { icon: "cottage" })).toBe("cottage");
  });
});
