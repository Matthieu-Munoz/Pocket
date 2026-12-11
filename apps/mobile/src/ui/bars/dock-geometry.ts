// The navigation dock's geometry and the bottom chrome's placement (bars
// spec § Dock, § Add, § Back-to-now accessory, § Content padding), pure.
//
// The dock floats `space.4` from the screen's sides and `space.4` above the
// bottom inset, 64dp tall, as wide as Add (56dp) and its 8dp gap leave. The
// selected tab is a 40dp pill holding its icon and label; the other three
// share the rest equally and are never under 48dp. The label's font scale
// stops at 1.15, and above it the pill tightens (10 / 12dp, 4dp gap). A
// label that still can't fit is shortened (ellipsis) before a target drops
// under 48dp.
import { motion, size, space } from "@pocket/tokens";
import { COPY } from "../copy";
import type { SymbolName } from "../system/Icon";
import { type Theme, withOpacity } from "../theme-map";

/** The four destinations, in order (09-content § Navigation and titles). */
export type TabName = "index" | "activity" | "plan" | "accounts";

export const DOCK_TABS: readonly {
  name: TabName;
  label: string;
  icon: SymbolName;
}[] = [
  { name: "index", label: COPY.tabs.home, icon: "home" },
  { name: "activity", label: COPY.tabs.activity, icon: "receipt_long" },
  { name: "plan", label: COPY.tabs.plan, icon: "edit_note" },
  {
    name: "accounts",
    label: COPY.tabs.accounts,
    icon: "account_balance_wallet",
  },
];

export const DOCK_LABEL_SCALE_CAP = 1.15;

/** The label's font scale: the system's, capped at 1.15. */
export function dockLabelScale(fontScale: number): number {
  return Math.min(fontScale, DOCK_LABEL_SCALE_CAP);
}

export type PillPadding = { start: number; end: number; gap: number };

const NORMAL: PillPadding = {
  start: space[3],
  end: space[4],
  gap: space["1half"],
};
/** 10dp has no space token: the spec's own number for large text. */
const TIGHT: PillPadding = { start: 10, end: space[3], gap: space[1] };

/** The pill's padding and icon-to-label gap at a font scale. */
export function pillPadding(fontScale: number): PillPadding {
  return fontScale > DOCK_LABEL_SCALE_CAP ? TIGHT : NORMAL;
}

export type DockGeometry = {
  /** The dock's outer width. */
  dockWidth: number;
  /** The tabs' width: the dock less its 4dp start and end padding. */
  inner: number;
  /** The selected tab's pill. */
  pill: number;
  /**
   * The selected tab's slot: the pill, plus 8dp on the dock's edge side when
   * it is the first or last tab, so the pill sits 12dp from the edge, as it
   * does from the top and bottom (spacing pass, 9 December).
   */
  slot: number;
  /** The extra inset of a selected end tab's pill (0 in the middle). */
  endInset: number;
  /** Each of the three other tabs. */
  other: number;
  /** Each side's hit slop that keeps an icon tab's target at 48dp. */
  hitSlop: number;
  /** The widest the label may draw (its own width unless it can't fit). */
  labelMax: number;
  padding: PillPadding;
};

/** The pill's inset from the dock's edges: (64 − 40) ÷ 2, on every side. */
export const PILL_INSET = (size.dock - size.dockIndicator) / 2;
/**
 * The narrowest an icon tab gets before the label is shortened: 44dp, which
 * a 2dp hit slop each side brings to the 48dp target (like the month
 * capsule's 44dp targets).
 */
export const MIN_SLOT = size.monthCapsuleButtonWidth;

const pillFor = (p: PillPadding, label: number) =>
  p.start + size.icon + p.gap + label + p.end;

/**
 * The dock at `screenWidth` with the selected label `labelWidth` wide (as
 * drawn, at the capped scale); `end` when the selected tab is the first or
 * the last.
 */
export function dockGeometry(i: {
  screenWidth: number;
  labelWidth: number;
  fontScale: number;
  end?: boolean;
}): DockGeometry {
  const dockWidth = i.screenWidth - 2 * space[4] - size.fab - space[2];
  const inner = dockWidth - 2 * space[1];
  const others = DOCK_TABS.length - 1;
  const endInset = i.end ? PILL_INSET - space[1] : 0;
  const room = (slot: number) => inner - others * slot - endInset;
  let padding = pillPadding(i.fontScale);
  if (pillFor(padding, i.labelWidth) > room(size.touchTarget)) padding = TIGHT;
  const natural = pillFor(padding, i.labelWidth);
  const maxPill = room(MIN_SLOT);
  const pill = Math.min(natural, maxPill);
  const labelMax = i.labelWidth - Math.max(0, natural - maxPill);
  const slot = pill + endInset;
  const other = (inner - slot) / others;
  return {
    dockWidth,
    inner,
    pill,
    slot,
    endInset,
    other,
    hitSlop: Math.max(0, (size.touchTarget - other) / 2),
    labelMax,
    padding,
  };
}

/** Each tab's x (from the dock's edge) and width, `selected` slot-wide. */
export function tabFrames(
  g: DockGeometry,
  selected: number,
  count: number,
): { x: number; width: number }[] {
  const frames: { x: number; width: number }[] = [];
  let x = space[1];
  for (let i = 0; i < count; i++) {
    const width = i === selected ? g.slot : g.other;
    frames.push({ x, width });
    x += width;
  }
  return frames;
}

/** The selected pill's frame: its slot less the end inset on the edge side. */
export function pillFrame(
  g: DockGeometry,
  slot: { x: number; width: number },
  selected: number,
): { x: number; width: number } {
  return { x: slot.x + (selected === 0 ? g.endInset : 0), width: g.pill };
}

/**
 * Where tab `i`'s icon starts, from the dock's edge: centred in an icon tab;
 * in the selected one, after the pill's start padding (and its end inset on
 * a first tab). The icons and the label move to it by transform, so a
 * switch lays nothing out while it plays (round 2, item 10).
 */
export function iconStart(
  g: DockGeometry,
  frame: { x: number; width: number },
  i: number,
  selected: number,
  count: number,
): number {
  if (i !== selected) return frame.x + (frame.width - size.icon) / 2;
  const inset = i === 0 && count > 1 ? g.endInset : 0;
  return frame.x + inset + g.padding.start;
}

/** The width the pill's middle piece is drawn at before it is scaled. */
export const PILL_MIDDLE = 100;
const PILL_END = size.dockIndicator;

/**
 * The pill as three pieces moved by transform only (no layout pass per
 * frame): two round ends (`size.dockIndicator` circles) at its start and
 * end, and a middle `PILL_MIDDLE` wide scaled to span the ends' centres.
 * The pill colour is opaque, so the overlaps don't show.
 */
export function pillParts(
  x: number,
  width: number,
): { start: number; end: number; middleX: number; middleScale: number } {
  "worklet";
  return {
    start: x,
    end: x + width - PILL_END,
    middleX: x + width / 2 - PILL_MIDDLE / 2,
    middleScale: Math.max(0, width - PILL_END) / PILL_MIDDLE,
  };
}

/** The dock's bottom edge above the screen's: `space.4` over the inset. */
export function dockBottom(insetBottom: number): number {
  return insetBottom + space[4];
}

/**
 * Add's view bottom (its 3dp press base included), so the pocket's 56dp
 * face is centred on the dock's centre line.
 */
export function addBottom(insetBottom: number): number {
  return (
    dockBottom(insetBottom) + size.dock / 2 - size.fab / 2 - size.pressDepth
  );
}

/** The accessory's bottom: `space.3` above the dock's top edge. */
export function accessoryBottom(insetBottom: number): number {
  return dockBottom(insetBottom) + size.dock + space[3];
}

/**
 * The scroll content's bottom padding: the inset + `space.4` + the dock +
 * `space.6`, so the last row clears the dock by 24dp; `space.3` + 40dp more
 * while the accessory shows.
 */
export function contentBottomPadding(
  insetBottom: number,
  accessory: boolean,
): number {
  return (
    dockBottom(insetBottom) +
    size.dock +
    space[6] +
    (accessory ? space[3] + size.monthCapsule : 0)
  );
}

/** What the chrome takes above the bottom inset; snackbars sit above it. */
export function chromeHeight(i: {
  accessory: boolean;
  hidden: boolean;
}): number {
  if (i.hidden) return 0;
  return (
    space[4] + size.dock + (i.accessory ? space[3] + size.monthCapsule : 0)
  );
}

export type ReselectAction = "scrollTop" | "backToNow" | "none";

/**
 * Tapping the current tab: its list goes back to the top; already there,
 * Accueil goes back to the current month (bars spec § Dock, Reselect).
 */
export function reselectAction(i: {
  tab: TabName;
  atTop: boolean;
  away: boolean;
}): ReselectAction {
  if (!i.atTop) return "scrollTop";
  if (i.tab === "index" && i.away) return "backToNow";
  return "none";
}

/** The hairline inside the dock's edge: `outline` 22 % light, `onSurfaceVariant` 10 % dark. */
const HAIRLINE = { light: 0.22, dark: 0.1 } as const;

/** The dock's colours (bars spec § Dock). */
export function dockLook(theme: Theme): {
  container: string;
  hairline: string;
  pill: string;
  onPill: string;
  icon: string;
  pressed: string;
} {
  const { colors, pocket } = theme;
  return {
    container: theme.dark ? colors.surfaceContainerHigh : pocket.object,
    hairline: theme.dark
      ? withOpacity(colors.onSurfaceVariant, HAIRLINE.dark)
      : withOpacity(colors.outline, HAIRLINE.light),
    pill: pocket.navIndicator,
    onPill: pocket.onNavIndicator,
    icon: colors.onSurfaceVariant,
    pressed: withOpacity(colors.onSurface, motion.stateLayer.pressed),
  };
}
