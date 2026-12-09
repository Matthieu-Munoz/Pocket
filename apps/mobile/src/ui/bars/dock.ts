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
  /** Each of the three other tabs. */
  other: number;
  /** The widest the label may draw (its own width unless it can't fit). */
  labelMax: number;
  padding: PillPadding;
};

const pillFor = (p: PillPadding, label: number) =>
  p.start + size.icon + p.gap + label + p.end;

/**
 * The dock at `screenWidth` with the selected label `labelWidth` wide (as
 * drawn, at the capped scale).
 */
export function dockGeometry(i: {
  screenWidth: number;
  labelWidth: number;
  fontScale: number;
}): DockGeometry {
  const dockWidth = i.screenWidth - 2 * space[4] - size.fab - space[2];
  const inner = dockWidth - 2 * space[1];
  const others = DOCK_TABS.length - 1;
  const maxPill = inner - others * size.touchTarget;
  let padding = pillPadding(i.fontScale);
  if (pillFor(padding, i.labelWidth) > maxPill) padding = TIGHT;
  const natural = pillFor(padding, i.labelWidth);
  const pill = Math.min(natural, maxPill);
  const labelMax = i.labelWidth - Math.max(0, natural - maxPill);
  return {
    dockWidth,
    inner,
    pill,
    other: (inner - pill) / others,
    labelMax,
    padding,
  };
}

/** Each tab's x (from the dock's edge) and width, `selected` pill-wide. */
export function tabFrames(
  g: DockGeometry,
  selected: number,
  count: number,
): { x: number; width: number }[] {
  const frames: { x: number; width: number }[] = [];
  let x = space[1];
  for (let i = 0; i < count; i++) {
    const width = i === selected ? g.pill : g.other;
    frames.push({ x, width });
    x += width;
  }
  return frames;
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
