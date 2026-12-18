import type { GroupColor } from "@pocket/shared";
import type { CSSProperties } from "react";
import type { IconName } from "@/ui/system/icon-names";

/** A group's colours as the objects read them (objects.css). */
export function groupVars(color: GroupColor): CSSProperties {
  const of = (role: string) => `var(--color-group-${color}-${role})`;
  return {
    "--fill": of("fill"),
    "--on-fill": of("on-fill"),
    "--track": of("track"),
    "--box": of("container"),
    "--edge": of("edge"),
  } as CSSProperties;
}

/** A view names its icon; the glyphs shipped are checked by icon-names.test. */
export const iconOf = (name: string) => name as IconName;

/** 0.371 → `37.1%`. */
export const percent = (part: number) =>
  `${Math.round(Math.min(1, Math.max(0, part)) * 1000) / 10}%`;

/** From here a bar's fill is drawn whole (D16.3): no slant, no rim of track. */
export const FULL_FROM = 0.97;

/**
 * A bar's fill (`obj-level`, D16.3): any amount above zero is at least a
 * nub with round ends (`data-some`), and one within reach of the end is drawn to
 * it, ending as the track does (`data-full`).
 */
export function levelFill(ratio: number) {
  const level = Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 0;
  const full = level >= FULL_FROM;
  return {
    "data-full": full || undefined,
    "data-some": level > 0 || undefined,
    style: { inlineSize: percent(full ? 1 : level) },
  } as const;
}

/** An object's amount in pencil: `num-pencil` with the style's own weight. */
export const PENCIL = {
  path: "text-amount-path num-pencil font-(--pencil-amount-path-font-weight) text-pencil",
  level:
    "text-amount-level num-pencil font-(--pencil-amount-level-font-weight) text-pencil",
  pace: "text-amount-pace num-pencil font-(--pencil-amount-pace-font-weight)",
  ticket:
    "text-amount-ticket num-pencil font-(--pencil-amount-ticket-font-weight) text-pencil",
  opened:
    "text-amount-opened num-pencil font-(--pencil-amount-opened-font-weight) text-pencil",
} as const;

/**
 * A name as drawn: its hyphens non-breaking (U+2011), so _Carte
 * titres-restaurant_ breaks between words, never at the hyphen (FZ-12). A
 * word too long for its box still breaks where the box's overflow-wrap
 * allows. Its spoken name keeps the plain hyphen.
 */
export const keepHyphens = (name: string) => name.replace(/-/g, "\u2011");
