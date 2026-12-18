import { describe, expect, it } from "vitest";
import { lineIcon } from "./line-icon";

describe("lineIcon (D14.6)", () => {
  const group = { icon: "local_bar" };
  it("a line's own icon wins", () => {
    expect(lineIcon({ icon: "movie" }, group)).toBe("movie");
  });
  it("null, absent or no line: the group's", () => {
    expect(lineIcon({ icon: null }, group)).toBe("local_bar");
    expect(lineIcon({}, group)).toBe("local_bar");
    expect(lineIcon(undefined, group)).toBe("local_bar");
  });
});
