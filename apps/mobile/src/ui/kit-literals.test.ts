// The kit's styles take their numbers from @pocket/tokens (Phase 2's
// leftover "raw literals in mobile styles", Phase 7 MK2): this reads every
// kit file (`ui/system`, `ui/pocket`, `ui/bars`, `ui/splash`, `ui/*`) and
// fails on a colour written out, a style property given a raw number, or a
// numeric constant in capitals, unless it is listed below with its reason.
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
const CONST_NUMBER =
  /^(?:export\s+)?const\s+([A-Z][A-Z0-9_]*)\s*=\s*(-?\d+(?:\.\d+)?)\s*;/gm;
const COLOR = /#[0-9a-fA-F]{3,8}\b|rgba?\(/g;

/**
 * What stays a number, and why. "Token asked" entries wait for the tokens
 * the lane asked the orchestrator for (Phase 7 MK2's contract request:
 * `size.checkbox` 18, `size.radio` 20, `size.radioDot` 10,
 * `size.selectionOutline` 2, `size.hairline` 1, `size.switchIcon` 16,
 * `size.switchThumb{Off,On,Pressed}` 16/24/28, `size.emptyStateMaxWidth` 320,
 * `size.syncIcon` 14, `opacity.textSelection` 0.4); each goes once its token
 * lands.
 */
const ALLOWED: Record<string, string> = {
  // Token asked.
  "system/Checkbox.tsx: const BOX = 18": "token asked: size.checkbox",
  "system/Checkbox.tsx: borderWidth: 2": "token asked: size.selectionOutline",
  "system/Checkbox.tsx: left: -2": "the outline's own width, outside the box",
  "system/Checkbox.tsx: top: -2": "the outline's own width, outside the box",
  "system/RadioGroup.tsx: const RING = 20": "token asked: size.radio",
  "system/RadioGroup.tsx: const DOT = 10": "token asked: size.radioDot",
  "system/RadioGroup.tsx: borderWidth: 2": "token asked: size.selectionOutline",
  "system/RadioGroup.tsx: borderWidth: 1": "token asked: size.hairline",
  "system/Switch.tsx: borderWidth: 2": "token asked: size.selectionOutline",
  "system/Switch.tsx: marginLeft: -2": "the outline's own width",
  "system/Switch.tsx: marginTop: -2": "the outline's own width",
  "system/selection-look.ts: const SWITCH_ICON = 16":
    "token asked: size.switchIcon",
  "system/field-colors.ts: const TEXT_SELECTION_ALPHA = 0.4":
    "token asked: opacity.textSelection",
  "pocket/EmptyState.tsx: maxWidth: 320":
    "token asked: size.emptyStateMaxWidth",
  "bars/Dock.tsx: borderWidth: 1": "token asked: size.hairline",
  "bars/MonthHeading.tsx: const SYNC_ICON = 14": "token asked: size.syncIcon",
  // The bars spec's own numbers, drawn once (bars design § Header, § Dock).
  "bars/MonthHeading.tsx: const OVERHANG = 3": "the highlighter's overhang",
  "bars/MonthHeading.tsx: const SWIPE_RADIUS = 3": "the highlighter's ends",
  "bars/BackToNowAccessory.tsx: const RISE = 10": "the accessory's rise",
  "bars/dock-geometry.ts: start: 10": "a geometry fixture's start, not a style",
  // Not dp: off-screen measuring rooms, a hidden anchor, a stacking order.
  "system/Tooltip.tsx: width: 1000": "an off-screen room to measure text in",
  "bars/Dock.tsx: width: 1000": "an off-screen room to measure labels in",
  "system/DateField.tsx: width: 1": "the native picker's invisible anchor",
  "system/DateField.tsx: height: 1": "the native picker's invisible anchor",
  "splash/AnimatedSplash.tsx: zIndex: 10": "above the app while it plays",
  "splash/AnimatedSplash.tsx: const NATIVE_IMAGE_DP = 96":
    "the native splash image's size, set by expo-splash-screen",
  // Counts, ratios, scales and times: not style values.
  "system/add-button.ts: const COLLAPSE_AFTER_DP = 8": "a scroll distance",
  "system/selection-look.ts: const CHIP_LABEL_MAX = 24": "characters",
  "pocket/separator.ts: const SEPARATOR_WIDEN_EM = 0.09": "em, not dp",
  "bars/dock-geometry.ts: const DOCK_LABEL_SCALE_CAP = 1.15": "a font scale",
  "bars/dock-geometry.ts: const PILL_MIDDLE = 100": "the scaled middle's base",
  "bars/header.ts: const HEADER_LARGE_TEXT = 1.15": "a font scale",
  "font-scale.ts: const STACK_AT_FONT_SCALE = 1.3": "a font scale",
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

function literals(): string[] {
  const found: string[] = [];
  for (const { name, source } of kitFiles()) {
    for (const m of source.matchAll(STYLE_NUMBER)) {
      if (m[2] === "0" || (m[1] === "opacity" && m[2] === "1")) continue;
      found.push(`${name}: ${m[0]}`);
    }
    for (const m of source.matchAll(CONST_NUMBER)) {
      if (TIMES.test(m[1] ?? "")) continue;
      found.push(`${name}: const ${m[1]} = ${m[2]}`);
    }
    for (const m of source.matchAll(COLOR)) found.push(`${name}: ${m[0]}`);
  }
  return found;
}

describe("The kit's numbers come from the tokens", () => {
  it("writes no colour and no raw style number outside the list", () => {
    expect(literals().filter((l) => !(l in ALLOWED))).toEqual([]);
  });

  it("lists nothing that is gone (the list shrinks as tokens land)", () => {
    const now = new Set(literals());
    expect(Object.keys(ALLOWED).filter((l) => !now.has(l))).toEqual([]);
  });
});
