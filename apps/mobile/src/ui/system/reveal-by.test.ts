// Home's line opened near the bottom (`home.lines.reveal-above-the-dock`,
// D14.4): its _Ajouter_ and _Opérations_ fell under the floating dock, where
// a tap hit the dock. The screen scrolls by what the opened line runs past
// the room the dock leaves, plus space.4, never so far that its own bar
// leaves the top, and measures the settled layout when a line above it is
// still closing.
import { space } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { revealBy } from "./reveal-by";

const VIEW = { viewTop: 100, viewHeight: 700, clearance: 120 };

describe("revealBy", () => {
  it("leaves a line that ends above the dock where it is", () => {
    expect(revealBy({ ...VIEW, top: 300, height: 300 })).toBe(0);
  });

  it("scrolls what runs under the dock, plus a margin", () => {
    // Room ends at 100 + 700 − 120 − 16 = 664; the line ends at 750.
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

  it("measures the settled layout while a line above is still closing", () => {
    // The panel above (200) is still there when the line is measured: once
    // it has closed, the line sits 200 higher and fits.
    expect(revealBy({ ...VIEW, top: 450, height: 300, above: 200 })).toBe(0);
    expect(revealBy({ ...VIEW, top: 600, height: 300, above: 100 })).toBe(
      600 - 100 + 300 - 664,
    );
  });
});
