// home.lines.reveal-above-the-dock (D14.4): Home's line opened near the
// bottom had its actions under the floating dock. The page scrolls by what
// the opened line runs past the room the dock leaves, plus a margin, never
// so far that its bar leaves the top, never back up, and not at all where
// there is no dock. Android's `revealBy`, in window pixels.
import { describe, expect, it } from "vitest";
import { revealBy } from "./spending-bar-reveal";

const VIEW = { viewHeight: 800, clearance: 120, margin: 16 };

describe("revealBy", () => {
  it("leaves a line that ends above the dock where it is", () => {
    expect(revealBy({ ...VIEW, top: 300, bottom: 600 })).toBe(0);
  });

  it("scrolls what runs under the dock, plus the margin", () => {
    // Room ends at 800 − 120 − 16 = 664; the line ends at 750.
    expect(revealBy({ ...VIEW, top: 450, bottom: 750 })).toBe(750 - 664);
  });

  it("never pushes the bar's top above the view", () => {
    // Taller than the room: its top stops a margin under the view's top.
    expect(revealBy({ ...VIEW, top: 400, bottom: 1300 })).toBe(400 - 16);
  });

  it("never scrolls back up, for a line already above the top", () => {
    expect(revealBy({ ...VIEW, top: 10, bottom: 900 })).toBe(0);
  });

  it("no dock (web medium and up, no clearance): nothing", () => {
    expect(revealBy({ ...VIEW, clearance: 0, top: 450, bottom: 900 })).toBe(0);
  });
});
