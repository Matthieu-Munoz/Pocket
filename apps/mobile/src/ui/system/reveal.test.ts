// Home's line opened near the bottom: its _Ajouter_ and _Opérations_ fell
// under the floating dock, where a tap hit the dock. The screen scrolls by
// what the opened line runs past the room the dock leaves, never so far
// that its own bar leaves the top.
import { space } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { revealBy } from "./reveal";

const VIEW = { viewTop: 100, viewHeight: 700, clearance: 120 };

describe("revealBy", () => {
  it("leaves a line that ends above the dock where it is", () => {
    expect(revealBy({ ...VIEW, top: 300, height: 300 })).toBe(0);
  });

  it("scrolls what runs under the dock, plus a margin", () => {
    // Room ends at 100 + 700 − 120 = 680; the line ends at 750.
    expect(revealBy({ ...VIEW, top: 450, height: 300 })).toBe(70 + space[4]);
  });

  it("never pushes the line's top above the view", () => {
    // Taller than the room: its top stops a margin under the view's top.
    expect(revealBy({ ...VIEW, top: 400, height: 900 })).toBe(
      400 - 100 - space[4],
    );
  });

  it("does nothing for a line already above the top", () => {
    expect(revealBy({ ...VIEW, top: 50, height: 900 })).toBe(0);
  });
});
