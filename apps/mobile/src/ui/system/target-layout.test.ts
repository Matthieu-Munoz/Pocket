import { size } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { type HitBox, hitTest } from "./hit-test";
import {
  buttonHitBoxes,
  CHIP_CLOSE_WIDTH,
  chipHitBoxes,
  MONTH_KEY,
  monthKeysHitBoxes,
  segmentedHitBoxes,
  type TargetLayout,
} from "./target-layout";

// The control in a row that hugs it (the kit's chip wrap, a form row), on a
// screen: the row's box is the control's box, as Yoga lays it out.
const ROW_TOP = 100;
const ROW_LEFT = 16;

function onScreen(layout: TargetLayout): HitBox {
  return {
    x: 0,
    y: 0,
    width: 360,
    height: 800,
    children: [
      {
        x: ROW_LEFT,
        y: ROW_TOP,
        width: layout.box.width,
        height: layout.box.height,
        children: [layout.box],
      },
    ],
  };
}

/** Screen y of the visible control's top and bottom edges. */
function edges(layout: TargetLayout) {
  const top = ROW_TOP + layout.box.y + layout.visual.top;
  return { top, bottom: top + layout.visual.height };
}

/** How many dp tall the target of `id` is along the vertical line at x. */
function targetHeight(screen: HitBox, x: number, id: string): number {
  let rows = 0;
  for (let y = 0; y < 800; y++) if (hitTest(screen, x, y) === id) rows++;
  return rows;
}

describe("hitTest (Android's TouchTargetHelper)", () => {
  const pressable: HitBox = {
    id: "p",
    x: 0,
    y: 10,
    width: 40,
    height: 20,
    hitSlop: { top: 8, bottom: 8 },
  };

  it("honours hitSlop inside a parent's box", () => {
    const parent = { x: 0, y: 0, width: 40, height: 40, children: [pressable] };
    expect(hitTest(parent, 20, 4)).toBe("p");
  });

  it("drops hitSlop outside a parent that clips", () => {
    const parent: HitBox = {
      x: 0,
      y: 10,
      width: 40,
      height: 20,
      clips: true,
      children: [{ ...pressable, y: 0 }],
    };
    const root = { x: 0, y: 0, width: 40, height: 40, children: [parent] };
    expect(hitTest(root, 20, 6)).toBeNull();
  });

  it("drops hitSlop outside a parent's box even when it doesn't clip", () => {
    const parent: HitBox = {
      x: 0,
      y: 10,
      width: 40,
      height: 20,
      children: [{ ...pressable, y: 0 }],
    };
    const root = { x: 0, y: 0, width: 40, height: 40, children: [parent] };
    expect(hitTest(root, 20, 6)).toBeNull();
  });
});

describe("chip target", () => {
  const filter = chipHitBoxes({ mainWidth: 96, removable: false });
  const input = chipHitBoxes({ mainWidth: 96, removable: true });
  const mainX = ROW_LEFT + 48;
  const closeX = ROW_LEFT + 96 + CHIP_CLOSE_WIDTH / 2;

  it("takes a tap 6dp above or below the visible chip", () => {
    const screen = onScreen(filter);
    const { top, bottom } = edges(filter);
    expect(hitTest(screen, mainX, top - 6)).toBe("chip");
    expect(hitTest(screen, mainX, bottom + 5)).toBe("chip");
  });

  it("is 48dp tall", () => {
    expect(targetHeight(onScreen(filter), mainX, "chip")).toBe(
      size.touchTarget,
    );
  });

  it("takes a tap 6dp above or below the close icon as a remove", () => {
    const screen = onScreen(input);
    const { top, bottom } = edges(input);
    expect(hitTest(screen, closeX, top - 6)).toBe("remove");
    expect(hitTest(screen, closeX, bottom + 5)).toBe("remove");
  });

  it("gives the close button a 48dp tall target", () => {
    expect(targetHeight(onScreen(input), closeX, "remove")).toBe(
      size.touchTarget,
    );
  });

  it("keeps the label's taps for the chip, not the close", () => {
    const screen = onScreen(input);
    const { top } = edges(input);
    expect(hitTest(screen, ROW_LEFT + 90, top + 16)).toBe("chip");
  });
});

describe("chip target width (10-accessibility: 48 × 48dp)", () => {
  /** How many dp wide the target of `id` is along the horizontal line at y. */
  function targetWidth(screen: HitBox, y: number, id: string): number {
    let cols = 0;
    for (let x = 0; x < 360; x++) if (hitTest(screen, x, y) === id) cols++;
    return cols;
  }

  it("gives a short label and its close button 48dp wide targets", () => {
    const short = chipHitBoxes({ mainWidth: 30, removable: true });
    const screen = onScreen(short);
    const { top } = edges(short);
    expect(targetWidth(screen, top + 16, "chip")).toBeGreaterThanOrEqual(
      size.touchTarget,
    );
    expect(targetWidth(screen, top + 16, "remove")).toBeGreaterThanOrEqual(
      size.touchTarget,
    );
  });

  it("draws the close part only as wide as its padding and icon", () => {
    const input = chipHitBoxes({ mainWidth: 96, removable: true });
    expect(input.closeFace).toBe(CHIP_CLOSE_WIDTH);
    expect(CHIP_CLOSE_WIDTH).toBeLessThan(size.touchTarget);
  });
});

describe("segmented buttons target", () => {
  const layout = segmentedHitBoxes({ width: 328, count: 3 });
  const middle = ROW_LEFT + 328 / 2;

  it("takes a tap 3dp above or below a segment", () => {
    const screen = onScreen(layout);
    const { top, bottom } = edges(layout);
    expect(hitTest(screen, middle, top - 3)).toBe("segment-1");
    expect(hitTest(screen, middle, bottom + 2)).toBe("segment-1");
  });

  it("gives every segment a target at least 48dp tall", () => {
    const screen = onScreen(layout);
    for (const [i, x] of [ROW_LEFT + 40, middle, ROW_LEFT + 290].entries()) {
      expect(targetHeight(screen, x, `segment-${i}`)).toBeGreaterThanOrEqual(
        size.touchTarget,
      );
    }
  });
});

describe("button target (no hitSlop: a wrapper that hugs the button keeps it 48dp)", () => {
  const based = buttonHitBoxes({ width: 120, hasBase: true });
  const flat = buttonHitBoxes({ width: 120, hasBase: false });
  const x = ROW_LEFT + 60;

  it("gives a 40dp button on its 3dp base a 48dp tall target", () => {
    expect(targetHeight(onScreen(based), x, "button")).toBe(size.touchTarget);
  });

  it("gives a tonal or text button (no base) a 48dp tall target", () => {
    expect(targetHeight(onScreen(flat), x, "button")).toBe(size.touchTarget);
  });

  it("takes a tap 2dp above or below the visible pill", () => {
    for (const layout of [based, flat]) {
      const screen = onScreen(layout);
      const { top, bottom } = edges(layout);
      expect(hitTest(screen, x, top - 2)).toBe("button");
      expect(hitTest(screen, x, bottom + 1)).toBe("button");
    }
  });

  it("is never narrower than 48dp (a short text button: OK)", () => {
    const short = buttonHitBoxes({ width: 30, hasBase: false });
    expect(short.box.width).toBe(size.touchTarget);
  });
});

describe("month keys target (round 2 § Item 8: 44dp wide, 48dp with the slop, as layout)", () => {
  const keys = monthKeysHitBoxes();
  const screen = onScreen(keys);
  const middle = ROW_TOP + MONTH_KEY.height / 2;
  /** Screen x of each key's centre. */
  const centre = (i: 0 | 1) =>
    ROW_LEFT + i * (MONTH_KEY.width + MONTH_KEY.gap) + MONTH_KEY.width / 2;
  /** How many dp wide the target of `id` is along the horizontal line at `middle`. */
  const targetWidth = (id: string) => {
    let columns = 0;
    for (let x = 0; x < 360; x++)
      if (hitTest(screen, x, middle) === id) columns++;
    return columns;
  };

  it("draws two 44 × 38dp keys on a 3dp base, 6dp apart: a 94 × 41dp box", () => {
    expect(MONTH_KEY).toEqual({ width: 44, height: 41, gap: 6 });
    expect(keys.box.width).toBe(94);
    expect(keys.box.height).toBe(41);
  });

  it("gives each key a 48dp tall target, 3.5dp past its box above and below", () => {
    expect(targetHeight(screen, centre(0), "previous")).toBe(48);
    expect(targetHeight(screen, centre(1), "next")).toBe(48);
    expect(hitTest(screen, centre(0), ROW_TOP - 3)).toBe("previous");
    expect(hitTest(screen, centre(1), ROW_TOP + MONTH_KEY.height + 3)).toBe(
      "next",
    );
  });

  it("gives each key a 48dp wide target that never reaches the other", () => {
    expect(targetWidth("previous")).toBe(48);
    expect(targetWidth("next")).toBe(48);
    expect(
      hitTest(screen, ROW_LEFT + MONTH_KEY.width + MONTH_KEY.gap / 2, middle),
    ).toBeNull();
  });
});
