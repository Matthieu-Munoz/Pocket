// How the buttons, the chip and the segmented buttons sit in their touch
// targets, as hit boxes for `hit-test.ts`. The components take their numbers
// from here.
import { size, space } from "@pocket/tokens";
import type { HitBox } from "./hit-test";

/** Room above and below a control drawn shorter than its 48dp target. */
export function targetInset(visual: number): number {
  return Math.max(0, (size.touchTarget - visual) / 2);
}

/** The 32dp chip sits 8dp down in a 48dp tall pressable. */
export const CHIP_INSET = targetInset(size.chip);
/** The 40dp segment sits 4dp down in a 48dp tall pressable. */
export const SEGMENT_INSET = targetInset(size.button);

/**
 * The close segment of an input chip: its padding around the 18dp icon. The
 * label ends with no padding of its own, so the close target starts where
 * the label stops (as Material's chip does).
 */
export const CHIP_CLOSE_PADDING = { left: space[3], right: space[2] };
export const CHIP_CLOSE_WIDTH =
  CHIP_CLOSE_PADDING.left + size.iconInline + CHIP_CLOSE_PADDING.right;
/**
 * The close's target: 48dp wide, its 38dp face drawn at the start and the
 * rest an invisible strip past the chip's end (Material's input chip).
 */
export const CHIP_CLOSE_TARGET = Math.max(CHIP_CLOSE_WIDTH, size.touchTarget);
/** The label's target, and so its visible part, is never narrower than 48dp. */
export const CHIP_MIN_WIDTH = size.touchTarget;

export type TargetLayout = {
  box: HitBox;
  /** An input chip's visible close part (dp), narrower than its target. */
  closeFace?: number;
  /** Where the visible control sits in `box`. */
  visual: { top: number; height: number };
};

/**
 * The chip as laid out: a row that doesn't clip, holding the label's
 * pressable and, on an input chip, the close's, each 48dp tall with its part
 * of the visible chip drawn inside. No hitSlop: Android drops a touch
 * outside a parent's layout box, so the target has to be layout.
 */
export function chipHitBoxes({
  mainWidth,
  removable,
}: {
  mainWidth: number;
  removable: boolean;
}): TargetLayout {
  const height = size.chip + 2 * CHIP_INSET;
  const main = Math.max(mainWidth, CHIP_MIN_WIDTH);
  const children: HitBox[] = [{ id: "chip", x: 0, y: 0, width: main, height }];
  if (removable) {
    children.push({
      id: "remove",
      x: main,
      y: 0,
      width: CHIP_CLOSE_TARGET,
      height,
    });
  }
  return {
    box: {
      x: 0,
      y: 0,
      width: main + (removable ? CHIP_CLOSE_TARGET : 0),
      height,
      children,
    },
    visual: { top: CHIP_INSET, height: size.chip },
    ...(removable ? { closeFace: CHIP_CLOSE_WIDTH } : null),
  };
}

/**
 * The segmented buttons as laid out: a row that doesn't clip, each segment a
 * 48dp tall pressable with its part of the pill (fill, border) drawn inside.
 */
export function segmentedHitBoxes({
  width,
  count,
}: {
  width: number;
  count: number;
}): TargetLayout {
  const height = size.button + 2 * SEGMENT_INSET;
  const each = width / count;
  return {
    box: {
      x: 0,
      y: 0,
      width,
      height,
      children: Array.from({ length: count }, (_, i) => ({
        id: `segment-${i}`,
        x: i * each,
        y: 0,
        width: each,
        height,
      })),
    },
    visual: { top: SEGMENT_INSET, height: size.button },
  };
}

/**
 * A month key (round 2 § Item 8): 44 × 38dp on its 3dp press base, so 41dp
 * tall, the two keys `space.1half` apart.
 */
export const MONTH_KEY = {
  width: size.monthCapsuleButtonWidth,
  height: size.monthCapsuleButtonHeight + size.pressDepth,
  gap: space["1half"],
};

/**
 * Each key's pressable is its 48 × 48dp target, the key centred in it and
 * pulled back to the key's own box by negative margins: the row stays
 * 94 × 41dp and the slop is layout, which Android honours (hitSlop past a
 * parent's box is dropped).
 */
export const MONTH_KEY_TARGET = {
  width: Math.max(size.touchTarget, MONTH_KEY.width),
  height: Math.max(size.touchTarget, MONTH_KEY.height),
  marginHorizontal:
    -(Math.max(size.touchTarget, MONTH_KEY.width) - MONTH_KEY.width) / 2,
  marginVertical:
    -(Math.max(size.touchTarget, MONTH_KEY.height) - MONTH_KEY.height) / 2,
};

/** The two month keys as laid out: a row that doesn't clip. */
export function monthKeysHitBoxes(): TargetLayout {
  const { width, height, marginHorizontal, marginVertical } = MONTH_KEY_TARGET;
  const key = (id: string, i: number): HitBox => ({
    id,
    x: i * (MONTH_KEY.width + MONTH_KEY.gap) + marginHorizontal,
    y: marginVertical,
    width,
    height,
  });
  return {
    box: {
      x: 0,
      y: 0,
      width: 2 * MONTH_KEY.width + MONTH_KEY.gap,
      height: MONTH_KEY.height,
      children: [key("previous", 0), key("next", 1)],
    },
    visual: { top: 0, height: MONTH_KEY.height },
  };
}

/**
 * The button's pressable: at least 48dp tall and wide (`size.touchTarget`),
 * the 40dp pill (plus its 3dp base on primary and secondary) centered in it.
 * The target is layout, not hitSlop, so a wrapper that hugs the button (an
 * empty state's action row) still passes every tap to it.
 */
export const BUTTON_TARGET = size.touchTarget;

export function buttonHitBoxes({
  width,
  hasBase,
}: {
  width: number;
  hasBase: boolean;
}): TargetLayout {
  const visual = size.button + (hasBase ? size.pressDepth : 0);
  const height = Math.max(visual, BUTTON_TARGET);
  const w = Math.max(width, BUTTON_TARGET);
  return {
    box: {
      x: 0,
      y: 0,
      width: w,
      height,
      children: [{ id: "button", x: 0, y: 0, width: w, height }],
    },
    visual: { top: (height - visual) / 2, height: visual },
  };
}
