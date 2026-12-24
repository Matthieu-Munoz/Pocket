// The visual logic both apps share, so web and Android draw Pocket's controls
// the same way (rebrand spec: docs/superpowers/specs/2026-12-08-rebrand-design.md).
// Results name tokens (`@pocket/tokens`), never colors: each app maps them.

export {
  ACTIVITY_COPY,
  addedText,
  duplicateMeta,
  duplicateRowMeta,
} from "./activity";
export { ADD_NONAME_COPY, addClosedNote, addKeepsName } from "./add-copy";
export { brandPocket } from "./brand-pocket";
export { POINT_COPY } from "./checkin-copy";
export { CLOTURE_COPY, type LeftoverSlip } from "./close-copy";
export { emojiFile } from "./emoji-file";
export { guessEmoji, recentEmojis, searchEmojis } from "./emoji-guess";
export { FAILURE_COPY } from "./failure";
export {
  GROUP_COLOR_LABELS,
  GROUP_ICON_THEMES,
  GROUP_ICONS,
  type GroupIcon,
  groupIconLabel,
  isGroupIcon,
  lineIcon,
} from "./group-icons";
export {
  breakdownView,
  PACE_COPY,
  type PaceRow,
  type PaceView,
  paceView,
  type RestBreakdown,
  type RestDetail,
  type RestRow,
  restOpens,
} from "./home-forecast";
export {
  EXPENSE_TIMINGS,
  type ExpenseTiming,
  genreOfKind,
  LINE_GENRES,
  LINE_KIND_LABELS,
  LINE_TYPES,
  type LineGenre,
  type LineType,
  lineTypeFrom,
  lineTypeLabel,
  lineTypeOf,
  TIMING_LEGEND,
  timingOfType,
  typeFields,
  typeOfTiming,
} from "./line-kind";
export {
  defaultAutomatic,
  formWithKind,
  formWithType,
  type KeptByKind,
  startingKind,
  typeOfGenre,
} from "./line-kind-form";
export {
  backToNowLabel,
  balancesAsOf,
  type MonthSwitcherOptions,
  type MonthSwitcherText,
  monthSwitcherText,
  type RangeSyncState,
  rangeSyncText,
} from "./month-switcher";
export { OUTLOOK_COPY } from "./outlook-copy";
export {
  OVER_HATCH,
  OVER_SWATCH_CORNER,
  OVER_TAG_PADDING_Y,
  overChoice,
  overTag,
  PLAN_MARK,
} from "./overspend";
export { REPORTS_COPY, type SpentMode } from "./reports-copy";
export { type RowName, rowName } from "./row-name";
export {
  dayLabel,
  type EditorMonthAmount,
  editorSummary,
  FREQUENCY_LABELS,
  fitMeta,
  fitSegments,
  joinSegments,
  type LineMeta,
  type LineMetaIcon,
  type LineRowOptions,
  lineMeta,
  type MetaParts,
  maxDrop,
  metaParts,
  monthWords,
  OVERRIDE_EXTRA_PLACEHOLDER,
  overrideAmountLabel,
  overrideMonths,
  overrideResult,
  type PlanLineText,
  type ScheduleContext,
  type ScheduleLine,
  type ScheduleSegment,
  type ScheduleSegmentKind,
  scheduleSegments,
  scheduleSummary,
  spokenLineLabel,
  usualMeta,
  WEEK_DAY_OPTIONS,
  weeklyMeta,
  withDe,
} from "./schedule";
export {
  SYNC_SHEET_COPY,
  type SyncSheetLine,
  type SyncSheetView,
  syncSheetView,
} from "./sync-sheet";
export {
  couldNotSend,
  notSentYet,
  type SyncSheetStatus,
  syncSheetOpens,
} from "./sync-waits";
export {
  closePending,
  inMonth,
  madeIn,
  postponeTo,
  UNDATED_ASK_DAYS,
  UNDATED_COPY,
  type UndatedWaiting,
  undatedAsked,
  undatedWaiting,
  undoneAtClose,
} from "./undated";

const n = (v: number) => String(Math.round(v * 1000) / 1000);

/**
 * The pocket shape as an SVG path: a flat top with `topRadius` corners,
 * straight sides, and a bottom that is an elliptical arc of horizontal radius
 * `width / 2` and vertical radius `depth`. `depth = width / 2` on a square is
 * the brand pocket (05-shape-elevation § The pocket shape). The depth is
 * clamped to the room under the corners.
 */
export function pocketPath(o: {
  width: number;
  height: number;
  topRadius: number;
  depth: number;
}): string {
  const { width: w, height: h, topRadius: r } = o;
  const depth = Math.min(o.depth, h - r);
  const rx = w / 2;
  const side = h - depth;
  return [
    `M${n(r)} 0`,
    `L${n(w - r)} 0`,
    `A${n(r)} ${n(r)} 0 0 1 ${n(w)} ${n(r)}`,
    `L${n(w)} ${n(side)}`,
    `A${n(rx)} ${n(depth)} 0 0 1 ${n(rx)} ${n(h)}`,
    `A${n(rx)} ${n(depth)} 0 0 1 0 ${n(side)}`,
    `L0 ${n(r)}`,
    `A${n(r)} ${n(r)} 0 0 1 ${n(r)} 0Z`,
  ].join("");
}

export type FieldInput = {
  focused: boolean;
  hovered?: boolean;
  error: boolean;
  disabled: boolean;
};

export type FieldLook = {
  border: "fieldBorder" | "onSurfaceVariant" | "primary" | "error" | "none";
  borderWidth: 0 | 1.5 | 2;
  halo: "focusHalo" | "errorContainer" | null;
  label: "onSurface" | "primary" | "disabled";
};

/** How a field (text, amount, select, date, search, notes) looks in a state. */
export function fieldLook(i: FieldInput): FieldLook {
  if (i.disabled)
    return { border: "none", borderWidth: 0, halo: null, label: "disabled" };
  if (i.error)
    return {
      border: "error",
      borderWidth: 2,
      halo: i.focused ? "errorContainer" : null,
      label: "onSurface",
    };
  if (i.focused)
    return {
      border: "primary",
      borderWidth: 2,
      halo: "focusHalo",
      label: "primary",
    };
  return {
    border: i.hovered ? "onSurfaceVariant" : "fieldBorder",
    borderWidth: 1.5,
    halo: null,
    label: "onSurface",
  };
}

export type PressVariant =
  | "primary"
  | "secondary"
  | "tonal"
  | "text"
  | "key"
  | "keySave"
  | "add";

export type PressBaseToken =
  | "pressBasePrimary"
  | "pressBaseSecondary"
  | "pressBaseKey";

export type PressLook = {
  /** How far the object has travelled down onto its base (dp/px). */
  offset: 0 | 3;
  base: PressBaseToken | null;
  animate: boolean;
};

/** `size.pressDepth` in tokens.json. */
const PRESS_DEPTH = 3;

const BASES: Record<PressVariant, PressBaseToken | null> = {
  primary: "pressBasePrimary",
  secondary: "pressBaseSecondary",
  tonal: null,
  text: null,
  key: "pressBaseKey",
  keySave: "pressBasePrimary",
  add: "pressBasePrimary",
};

/** Whether a pressable object sits on a base, and where it is while pressed. */
export function pressLook(i: {
  variant: PressVariant;
  pressed: boolean;
  disabled: boolean;
  reducedMotion: boolean;
}): PressLook {
  const base = i.disabled ? null : BASES[i.variant];
  if (base === null) return { offset: 0, base: null, animate: false };
  return {
    offset: i.pressed ? PRESS_DEPTH : 0,
    base,
    animate: !i.reducedMotion,
  };
}
