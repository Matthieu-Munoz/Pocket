// The app's styles take their numbers from @pocket/tokens (Phase 2's
// leftover "raw literals in mobile styles", Phase 7 MK2, audit AS-10a): this
// reads every file under `ui/`, and the rest of `src/` (RA-03: sync-mode,
// safety, keys, notifications, update, app…; `src/test/` is the harness, not
// the app) under a `src/` name, and fails on a colour written out, a style
// property or a JSX size prop given a raw number, a numeric constant in
// capitals, or a font family named outside fonts.ts (RA-03: the families go
// through `textStyle`, `amountTextStyle` and fonts.ts' helpers, which keep
// the pencil and ink cuts), unless it is listed below with its reason.
// A new one is a token to use or to ask for, not a line to add here.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const UI = decodeURIComponent(new URL("./", import.meta.url).pathname);
const SRC = join(UI, "..");

/**
 * Ratchet: folders a Wave B lane (or the parallel objects lane) still
 * sweeps, with the most literals each may hold. A cap only comes down.
 */
const PENDING: Record<string, { lane: string; max: number }> = {};

const KEYS = [
  "width",
  "height",
  "minWidth",
  "minHeight",
  "maxWidth",
  "maxHeight",
  "padding\\w*",
  "margin\\w*",
  "border\\w*Radius",
  "border\\w*Width",
  "fontSize",
  "lineHeight",
  "gap",
  "rowGap",
  "columnGap",
  "top",
  "left",
  "right",
  "bottom",
  "start",
  "end",
  "letterSpacing",
  "elevation",
  "opacity",
  "zIndex",
].join("|");
const STYLE_NUMBER = new RegExp(
  `\\b(${KEYS})\\s*:\\s*(-?\\d+(?:\\.\\d+)?)\\b(?!\\s*[*/+%-])`,
  "g",
);
/** A size written out as a JSX prop: `<Svg width={18}>`, `strokeWidth={2}`. */
const JSX_NUMBER = new RegExp(
  `\\b(${KEYS}|size|radius|strokeWidth|r|rx|ry)=\\{\\s*(-?\\d+(?:\\.\\d+)?)\\s*\\}`,
  "g",
);
const CONST_NUMBER =
  /^(?:export\s+)?const\s+([A-Z][A-Z0-9_]*)\s*=\s*(-?\d+(?:\.\d+)?)\s*;/gm;
const COLOR = /#[0-9a-fA-F]{3,8}\b|rgba?\(/g;

/** What stays a number, and why. */
const ALLOWED: Record<string, string> = {
  // Point and Clôture as locked (D14): a font-scale cap and a share, not sizes.
  "checkin/CheckInParts.tsx: const CAPTION_CAP = 1.4":
    "seven day captions side by side, as Home's history",
  "close/close-page.ts: const ONE_LINE_FROM = 0.34":
    "the lock's share from which a caption keeps one line, as Plan's",
  "close/close-page.ts: const CAPTION_FROM = 0.13":
    "the lock's share under which a caption is hidden, as Plan's",
  // The bars spec's own numbers, drawn once (bars design § Header, § Dock).
  "bars/MonthHeading.tsx: const OVERHANG = 3": "the highlighter's overhang",
  "bars/MonthHeading.tsx: const SWIPE_RADIUS = 3": "the highlighter's ends",
  "bars/BackToNowAccessory.tsx: const RISE = 10": "the accessory's rise",
  "bars/dock-geometry.ts: start: 10": "a geometry fixture's start, not a style",
  // The locked prototypes' own drawings, with no token yet (contract
  // request: a size token for each).
  "account/SignInScreen.tsx: size={64}": "sign-in's brand mark",
  "account/SignInScreen.tsx: const WORDMARK_WIDTH = 168": "sign-in's wordmark",
  "setup/frame.tsx: const NARROW = 360":
    "decouverte's width from which a step's title is 25/31, not 22/27",
  "system/FieldFrame.tsx: width: 130": "decouverte's balance field in its row",
  "accounts/AccountDayReader.tsx: strokeWidth={2.5}": "the day reader's line",
  "accounts/AccountDayReader.tsx: strokeWidth={2}": "the day reader's marks",
  "accounts/AccountDayReader.tsx: strokeWidth={4}": "the day reader's dot ring",
  "accounts/AccountDayReader.tsx: opacity={0.3}": "the day reader's halo",
  "accounts/ComptesDetail.tsx: maxWidth: 540": "Comptes' column",
  "accounts/ComptesList.tsx: maxWidth: 540": "Comptes' column",
  "accounts/ComptesSavings.tsx: fontSize: 17":
    "_Créer une poche_, the pot's size",
  "accounts/ComptesSavings.tsx: width: 113": "a pot's outline",
  "accounts/ComptesSavings.tsx: height: 84": "a pot's outline",
  "accounts/ComptesSavings.tsx: width={113}": "a pot's outline",
  "accounts/ComptesSavings.tsx: height={84}": "a pot's outline",
  "accounts/ComptesSavings.tsx: lineHeight: 18": "a pot's fact",
  "accounts/ComptesSkeleton.tsx: width: 113": "a pot's outline",
  "accounts/ComptesSkeleton.tsx: height: 84": "a pot's outline",
  "accounts/ComptesSkeleton.tsx: height={84}": "a pot's outline",
  "accounts/parts.tsx: const NAME_MIN = 88": "a name's least width",
  "activity/ActivityAvatar.tsx: width: 42": "the avatar's slanted card",
  "activity/ActivityAvatar.tsx: height: 40": "the avatar's slanted card",
  "activity/ActivityAvatar.tsx: width={42}": "the avatar's slanted card",
  "activity/ActivityAvatar.tsx: height={40}": "the avatar's slanted card",
  "activity/ActivityAvatar.tsx: borderRadius: 7": "the avatar's slanted card",
  "activity/ActivityChoices.tsx: borderWidth: 3": "the chosen tile's border",
  "activity/ActivityPocketView.tsx: const DIMMED = 0.32":
    "the lock's bar parts beside the one read",
  "system/fold.tsx: minWidth: 0.01":
    "not a size: Yoga measures nothing in a frame exactly 0 wide",
  "system/list-fade.tsx: zIndex: 11":
    "over a scroll view's pinned headers, at 10",
  "activity/ActivitySkeleton.tsx: width={120}": "a skeleton's text bar",
  "activity/ActivitySkeleton.tsx: width={56}": "a skeleton's text bar",
  "activity/ActivitySkeleton.tsx: height={16}": "a skeleton's text bar",
  "activity/ActivitySkeleton.tsx: height={14}": "a skeleton's text bar",
  // Not dp: off-screen measuring rooms, a hidden anchor, a stacking order.
  "system/Tooltip.tsx: width: 1000": "an off-screen room to measure text in",
  "bars/Dock.tsx: width: 1000": "an off-screen room to measure labels in",
  "objects/FigureButton.tsx: left: -9999": "an off-screen measure (AS-10b)",
  "objects/FigureButton.tsx: width: 4000": "an off-screen measure (AS-10b)",
  "system/DateField.tsx: width: 1": "the native picker's invisible anchor",
  "system/DateField.tsx: height: 1": "the native picker's invisible anchor",
  "system/FormSheet.tsx: width: 1": "the native sheet's invisible anchor",
  "system/FormSheet.tsx: height: 1": "the native sheet's invisible anchor",
  "system/ConfirmDialog.tsx: width: 1": "the native dialog's invisible anchor",
  "system/ConfirmDialog.tsx: height: 1": "the native dialog's invisible anchor",
  "splash/AnimatedSplash.tsx: zIndex: 10": "above the app while it plays",
  "splash/AnimatedSplash.tsx: const NATIVE_IMAGE_DP = 96":
    "the native splash image's size, set by expo-splash-screen",
  "system/Arrive.tsx: const BELOW = 24": "a row's place in its list",
  "system/keyboard.ts: const SHEET_MAX_WIDTH = 640":
    "Material's widest sheet, set by Compose",
  "system/keyboard.ts: const SAME = 0.5":
    "two measures this close are one place: under a pixel",
  "add/sheets.tsx: width: 1": "the native sheet's invisible anchor",
  "add/sheets.tsx: height: 1": "the native sheet's invisible anchor",
  // Counts, ratios, scales and times: not style values.
  "activity/SearchView.tsx: const PAGE = 50": "rows a page",
  "activity/SearchView.tsx: const AHEAD = 600": "a scroll distance",
  "activity/TransactionRow.tsx: const META_LINES = 2": "lines",
  "activity/detail.ts: const SWIPE_THRESHOLD = 0.4": "a ratio",
  "activity/swipe-gesture.ts: const SWIPE_SLOP = 16": "a finger's distance",
  "activity/swipe-gesture.ts: const SCROLL_SLOP = 8": "a finger's distance",
  "add/AmountEntry.tsx: const MIN_ENTRY_SIZE = 40":
    "the least size it shrinks to",
  "add/EmojiSheet.tsx: const EMOJI_COLUMNS = 6": "columns",
  "add/EmojiSheet.tsx: const RECENT_MAX = 12": "emojis",
  "add/deep-link.ts: const SHARED_TEXT_MAX = 1000": "characters",
  "add/keypad-input.ts: const MAX_INTEGER_DIGITS = 5": "digits",
  "add/keypad-input.ts: const MAX_DECIMALS = 2": "digits",
  "add/keypad-size.ts: const TALL_WINDOW = 800": "a window's height",
  "add/keypad-size.ts: const ROWS = 4": "rows",
  "add/lines.ts: const MAX_CHIPS = 5": "chips",
  "settings/open-export.ts: const GRANT_READ_URI = 1": "an Android intent flag",
  "system/Pressable.tsx: const MOVE_SLOP = 8": "a finger's distance",
  "system/selection-look.ts: const CHIP_LABEL_MAX = 24": "characters",
  "pocket/separator.ts: const SEPARATOR_WIDEN_EM = 0.12": "em, not dp",
  "system/AddButtonSecond.tsx: const ICON = 22": "the second action's icon",
  "system/add-button-hold.ts: const SLOP = 8": "Android's touch slop",
  "system/add-button-hold.ts: const REACH = 8": "a finger on the pill's edge",
  "system/add-button.ts: const ADD_BAR_TILT = -4": "degrees",
  "bars/dock-geometry.ts: const DOCK_LABEL_SCALE_CAP = 1.15": "a font scale",
  "bars/dock-geometry.ts: const PILL_MIDDLE = 100": "the scaled middle's base",
  "bars/header.ts: const HEADER_LARGE_TEXT = 1.15": "a font scale",
  "setup/plan-rows.ts: const SHORTEST = 0.12":
    "decouverte's least share of a planned bar",
  "font-scale.ts: const STACK_AT_FONT_SCALE = 1.3": "a font scale",
  "font-scale.ts: const ONE_COLUMN_AT_FONT_SCALE = 1.7": "a font scale",
  "splash/exit.ts: const EXIT_FADE_FROM = 0.95": "a timeline fraction",
};
/** Outside `ui/` (RA-03): what stays a number there, and why. */
const OUTSIDE_UI: Record<string, string> = {
  "src/keys/rotation-store.ts: const ASIDE_NEVER_ASKED_MAX = 5":
    "key changes kept in the list",
  "src/sync-mode/dialogs.tsx: width: 1": "the native dialog's invisible host",
  "src/sync-mode/dialogs.tsx: height: 1": "the native dialog's invisible host",
  "src/notifications/TimeDialog.tsx: width: 1":
    "the native picker's invisible host",
  "src/notifications/TimeDialog.tsx: height: 1":
    "the native picker's invisible host",
  "src/safety/LockParts.tsx: const MARK = 96":
    "the lock screen's brand mark, as sign-in's",
  "src/keys/parts.tsx: const QUIET = 3": "the QR code's quiet zone, in modules",
  "src/keys/kit.ts: height: 1.5": "the printed kit's CSS line height, not dp",
  // Counts, versions and sizes: not style values.
  "src/data/local-store/data-port.ts: const UNREADABLE_OLD_QUEUE = 1":
    "a queue version",
  "src/data/local-store/sqlite-adapter.ts: const STORE_SCHEMA_VERSION = 2":
    "a schema version",
  "src/data/local-store/sqlite-adapter.ts: const CHUNK = 100": "rows a write",
  "src/data/local-store/controller.ts: const MAX_ADOPT_PASSES = 5": "passes",
  "src/data/local-store/sync-runner.ts: const MAX_PUSH_ROUNDS = 50": "rounds",
  "src/data/sqlite-storage.ts: const CACHE_VERSION = 1": "a cache version",
  "src/data/sqlite-storage.ts: const LOCAL_SCHEMA_VERSION = 1":
    "a schema version",
  "src/data/store.ts: const SERVER_ERRORS_BEFORE_FAILING = 3": "errors",
  "src/notifications/scheduler.ts: const REMINDER_HORIZON_DAYS = 60": "days",
  "src/safety/restore.ts: const RESTORE_PAGE = 200": "rows a page",
};
Object.assign(ALLOWED, OUTSIDE_UI);
const TIMES = /_(MS|TRIES)$|^(CLOSED_FROM|CLOSED_TO|WIPE_END)$/;

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return walk(path);
    return /\.tsx?$/.test(entry) && !/\.test\.tsx?$/.test(entry) ? [path] : [];
  });
}

function kitFiles(): { name: string; source: string }[] {
  const outside = walk(SRC).filter(
    (path) => !path.startsWith(UI) && !path.startsWith(join(SRC, "test")),
  );
  return [...walk(UI), ...outside].map((path) => ({
    name: path.startsWith(UI)
      ? relative(UI, path)
      : `src/${relative(SRC, path)}`,
    source: readFileSync(path, "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, ""),
  }));
}

/** A family written out: fonts.ts alone names the files. */
const FAMILY = /fontFamily\s*:\s*["'`]Pocket[^"'`]*["'`]/g;

/** The raw numbers and colours a source writes out. */
function rawIn(source: string): string[] {
  const found: string[] = [];
  for (const numbers of [STYLE_NUMBER, JSX_NUMBER])
    for (const m of source.matchAll(numbers))
      if (m[2] !== "0" && !(m[1] === "opacity" && m[2] === "1"))
        found.push(m[0]);
  for (const m of source.matchAll(CONST_NUMBER))
    if (!TIMES.test(m[1] ?? "")) found.push(`const ${m[1]} = ${m[2]}`);
  for (const m of source.matchAll(COLOR)) found.push(m[0]);
  for (const m of source.matchAll(FAMILY)) found.push(m[0]);
  return found;
}

function literals(): string[] {
  return kitFiles()
    .filter(({ name }) => name !== "fonts.ts")
    .flatMap(({ name, source }) =>
      rawIn(source).map((raw) => `${name}: ${raw}`),
    );
}

const pendingIn = (l: string) =>
  Object.keys(PENDING).find((folder) => l.startsWith(folder));

describe("The kit's numbers come from the tokens", () => {
  it("writes no colour and no raw style number outside the list", () => {
    expect(literals().filter((l) => !(l in ALLOWED) && !pendingIn(l))).toEqual(
      [],
    );
  });

  it("holds no more than its cap in a folder a later lane sweeps", () => {
    const counts = Object.fromEntries(
      Object.keys(PENDING).map((folder) => [
        folder,
        literals().filter((l) => !(l in ALLOWED) && pendingIn(l) === folder)
          .length,
      ]),
    );
    for (const [folder, { max }] of Object.entries(PENDING))
      expect(counts[folder], folder).toBeLessThanOrEqual(max);
  });

  it("names a family only in fonts.ts (RA-03)", () => {
    expect(rawIn('{ fontFamily: "PocketNum-SemiBold", fontSize: 15 }')).toEqual(
      ["fontSize: 15", 'fontFamily: "PocketNum-SemiBold"'],
    );
  });

  it("lists nothing that is gone (the list shrinks as tokens land)", () => {
    const now = new Set(literals());
    expect(Object.keys(ALLOWED).filter((l) => !now.has(l))).toEqual([]);
  });

  it("reads a size given as a JSX prop, not a count (MK-P10)", () => {
    expect(
      rawIn(
        "<Svg width={18} height={ 4.5 }><Path strokeWidth={2} /></Svg>" +
          "<Text numberOfLines={1} /><Icon size={size.icon} />" +
          "<PressBase radius={0} />",
      ),
    ).toEqual(["width={18}", "height={ 4.5 }", "strokeWidth={2}"]);
  });
});
