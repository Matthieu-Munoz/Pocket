// The kit's styles take their numbers from @pocket/tokens (Phase 2's
// leftover "raw literals in mobile styles", Phase 7 MK2): this reads every
// kit file (`ui/system`, `ui/pocket`, `ui/bars`, `ui/splash`, `ui/*`) and
// fails on a colour written out, a style property or a JSX size prop given a
// raw number, or a numeric constant in capitals, unless it is listed below with its reason.
// A new one is a token to use or to ask for, not a line to add here.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const UI = decodeURIComponent(new URL("./", import.meta.url).pathname);
const DIRS = [".", "system", "system/snackbar", "pocket", "bars", "splash"];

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
  // The bars spec's own numbers, drawn once (bars design § Header, § Dock).
  "bars/MonthHeading.tsx: const OVERHANG = 3": "the highlighter's overhang",
  "bars/MonthHeading.tsx: const SWIPE_RADIUS = 3": "the highlighter's ends",
  "bars/BackToNowAccessory.tsx: const RISE = 10": "the accessory's rise",
  "bars/dock-geometry.ts: start: 10": "a geometry fixture's start, not a style",
  // The locked prototype's own, in what a Pocket object opens or holds.
  "system/Button.tsx: fontSize: 15": "a button on a Pocket object",
  "system/SheetHeader.tsx: fontSize: 21": "an object's sheet's title",
  "system/SheetHeader.tsx: lineHeight: 26": "an object's sheet's title",
  "system/SheetHeader.tsx: const SHEET_SCRIM = 0.47": "its scrim's opacity",
  // Not dp: off-screen measuring rooms, a hidden anchor, a stacking order.
  "system/Tooltip.tsx: width: 1000": "an off-screen room to measure text in",
  "bars/Dock.tsx: width: 1000": "an off-screen room to measure labels in",
  "system/DateField.tsx: width: 1": "the native picker's invisible anchor",
  "system/DateField.tsx: height: 1": "the native picker's invisible anchor",
  "system/FormSheet.tsx: width: 1": "the native sheet's invisible anchor",
  "system/FormSheet.tsx: height: 1": "the native sheet's invisible anchor",
  "system/ConfirmDialog.tsx: width: 1": "the native dialog's invisible anchor",
  "system/ConfirmDialog.tsx: height: 1": "the native dialog's invisible anchor",
  "splash/AnimatedSplash.tsx: zIndex: 10": "above the app while it plays",
  "splash/AnimatedSplash.tsx: const NATIVE_IMAGE_DP = 96":
    "the native splash image's size, set by expo-splash-screen",
  "system/keyboard.ts: const SHEET_MAX_WIDTH = 640":
    "Material's widest sheet, set by Compose",
  "system/keyboard.ts: const SAME = 0.5":
    "two measures this close are one place: under a pixel",
  // Counts, ratios, scales and times: not style values.
  "system/add-button.ts: const COLLAPSE_AFTER_DP = 8": "a scroll distance",
  "system/Pressable.tsx: const MOVE_SLOP = 8": "a finger's distance",
  "system/selection-look.ts: const CHIP_LABEL_MAX = 24": "characters",
  "pocket/separator.ts: const SEPARATOR_WIDEN_EM = 0.12": "em, not dp",
  "pocket/line-bar.ts: const MIN_FILL = 6": "the shortest fill drawn",
  "pocket/line-bar.ts: const MIN_MARK = 8": "the plan mark's least place",
  "system/AddButtonSecond.tsx: const ICON = 22": "the second action's icon",
  "system/add-button-hold.ts: const SLOP = 8": "Android's touch slop",
  "system/add-button-hold.ts: const REACH = 8": "a finger on the pill's edge",
  "system/add-button.ts: const ADD_BAR_TILT = -4": "degrees",
  "bars/dock-geometry.ts: const DOCK_LABEL_SCALE_CAP = 1.15": "a font scale",
  "bars/dock-geometry.ts: const PILL_MIDDLE = 100": "the scaled middle's base",
  "bars/header.ts: const HEADER_LARGE_TEXT = 1.15": "a font scale",
  "font-scale.ts: const STACK_AT_FONT_SCALE = 1.3": "a font scale",
  "font-scale.ts: const ONE_COLUMN_AT_FONT_SCALE = 1.7": "a font scale",
  "splash/exit.ts: const EXIT_FADE_FROM = 0.95": "a timeline fraction",
};
const TIMES = /_(MS|TRIES)$|^(CLOSED_FROM|CLOSED_TO|WIPE_END)$/;

function kitFiles(): { name: string; source: string }[] {
  const files: { name: string; source: string }[] = [];
  for (const dir of DIRS) {
    for (const entry of readdirSync(join(UI, dir))) {
      if (!/\.tsx?$/.test(entry) || /\.test\.tsx?$/.test(entry)) continue;
      const source = readFileSync(join(UI, dir, entry), "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\/\/.*$/gm, "");
      files.push({ name: dir === "." ? entry : `${dir}/${entry}`, source });
    }
  }
  return files;
}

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
  return found;
}

function literals(): string[] {
  return kitFiles().flatMap(({ name, source }) =>
    rawIn(source).map((raw) => `${name}: ${raw}`),
  );
}

describe("The kit's numbers come from the tokens", () => {
  it("writes no colour and no raw style number outside the list", () => {
    expect(literals().filter((l) => !(l in ALLOWED))).toEqual([]);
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
