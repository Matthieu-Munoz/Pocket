// Colors of the selection controls (rebrand spec § Selection controls, §
// Chips and segmented buttons): Pocket components themed in Encre, no base
// (they toggle, they don't press). Selected chips and segments use
// primaryContainer: a selection, not a brand surface.
import { motion, size } from "@pocket/tokens";
import { type Theme, withOpacity } from "../theme-map";
import type { Haptic } from "./haptic-kinds";

type Colors = Pick<Theme, "colors" | "pocket">;

export type ChipLook = {
  fill: string | null;
  /** 1.5dp (`size.fieldBorder`). */
  border: string | null;
  content: string;
};

function faded(theme: Colors) {
  return {
    content: withOpacity(
      theme.colors.onSurface,
      motion.stateLayer.disabledContent,
    ),
    line: withOpacity(
      theme.colors.onSurface,
      motion.stateLayer.disabledContainer,
    ),
  };
}

export function chipLook(
  selected: boolean,
  disabled: boolean,
  theme: Colors,
): ChipLook {
  const c = theme.colors;
  if (disabled) {
    const f = faded(theme);
    return { fill: null, border: f.line, content: f.content };
  }
  return selected
    ? { fill: c.primaryContainer, border: null, content: c.onPrimaryContainer }
    : {
        fill: theme.pocket.field,
        border: c.outlineVariant,
        content: c.onSurfaceVariant,
      };
}

export function segmentLook(
  selected: boolean,
  disabled: boolean,
  theme: Colors,
): ChipLook {
  const c = theme.colors;
  if (disabled) {
    const f = faded(theme);
    return { fill: null, border: f.line, content: f.content };
  }
  return selected
    ? {
        fill: c.primaryContainer,
        border: c.outlineVariant,
        content: c.onPrimaryContainer,
      }
    : {
        fill: theme.pocket.field,
        border: c.outlineVariant,
        content: c.onSurface,
      };
}

/** Checkbox box and radio ring: `mark` is the fill or ring, `onMark` the check on it. */
export function checkLook(
  checked: boolean,
  disabled: boolean,
  theme: Colors,
): { mark: string; onMark: string } {
  const c = theme.colors;
  if (disabled) return { mark: faded(theme).content, onMark: c.surface };
  return checked
    ? { mark: c.primary, onMark: c.onPrimary }
    : { mark: c.onSurfaceVariant, onMark: c.onPrimary };
}

/** Two decimals, so the path reads the same as the web's. */
const r2 = (n: number) => Number(n.toFixed(2));

/**
 * The checkbox's check in a `box`-dp box, as Material draws it: from
 * (0.2, 0.5) down to (0.4, 0.7) and up to (0.8, 0.3) of the box. The web
 * checkbox draws the same path. `length` is the stroke's length, for the
 * draw-in (06-motion § Touch reactions, Checkbox).
 */
export function checkMark(box: number): { d: string; length: number } {
  const p = [
    [0.2, 0.5],
    [0.4, 0.7],
    [0.8, 0.3],
  ].map(([x, y]) => [r2((x as number) * box), r2((y as number) * box)]);
  const [a, b, c] = p as [[number, number], [number, number], [number, number]];
  return {
    d: `M${a[0]} ${a[1]}L${b[0]} ${b[1]}L${c[0]} ${c[1]}`,
    length:
      Math.hypot(b[0] - a[0], b[1] - a[1]) +
      Math.hypot(c[0] - b[0], c[1] - b[1]),
  };
}

/**
 * The check at `progress` (0 unchecked, 1 checked): it draws in, or under
 * reduced motion it is already drawn and only fades.
 */
export function checkMarkFrame(
  length: number,
  progress: number,
  reducedMotion: boolean,
): { strokeDashoffset: number; opacity: number } {
  "worklet";
  if (reducedMotion) return { strokeDashoffset: 0, opacity: progress };
  return {
    strokeDashoffset: length * (1 - progress),
    opacity: progress > 0 ? 1 : 0,
  };
}

export type SwitchLook = {
  track: string;
  /** 2dp, off only. */
  trackBorder: string | null;
  thumb: string;
  /** The 16dp `check` in the thumb, on only (state is never color only). */
  icon: string | null;
};

export function switchLook(
  on: boolean,
  disabled: boolean,
  theme: Colors,
): SwitchLook {
  const c = theme.colors;
  if (disabled) {
    const f = faded(theme);
    return on
      ? { track: f.line, trackBorder: null, thumb: c.surface, icon: f.content }
      : { track: f.line, trackBorder: f.line, thumb: f.content, icon: null };
  }
  return on
    ? {
        track: c.primary,
        trackBorder: null,
        thumb: c.onPrimary,
        icon: c.primary,
      }
    : {
        track: c.surfaceContainerHighest,
        trackBorder: c.outline,
        thumb: c.outline,
        icon: null,
      };
}

/**
 * The thumb's check: the look's colour at full opacity when on; off, it
 * fades to 0 in the last colour it had (06-motion § Touch reactions, Switch).
 */
export function switchIcon(
  look: SwitchLook,
  lastTint: string,
): { tint: string; opacity: 0 | 1 } {
  return look.icon
    ? { tint: look.icon, opacity: 1 }
    : { tint: lastTint, opacity: 0 };
}

/** The check in the on thumb (pocket-controls § Switch). */
export const SWITCH_ICON = 16;

const TRACK_HEIGHT = 32;
/** The thumb's center: 16dp from the start when off, 16dp from the end when on. */
const CENTER_OFF = TRACK_HEIGHT / 2;
const CENTER_ON = size.switchTrackWidth - TRACK_HEIGHT / 2;

/** Thumb size and position in the 52 × 32 track: 16 off, 24 on, 28 while pressed. */
export function switchThumb(
  on: boolean,
  pressed: boolean,
): { size: number; left: number; top: number } {
  const thumb = pressed ? 28 : on ? 24 : 16;
  const center = on ? CENTER_ON : CENTER_OFF;
  return {
    size: thumb,
    left: center - thumb / 2,
    top: (TRACK_HEIGHT - thumb) / 2,
  };
}

export const SWITCH_TRACK_HEIGHT = TRACK_HEIGHT;

export function switchHaptic(on: boolean): Haptic {
  return on ? "toggleOn" : "toggleOff";
}
