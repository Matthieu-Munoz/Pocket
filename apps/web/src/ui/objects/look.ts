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
    "--accent": of("accent"),
  } as CSSProperties;
}

/** A view names its icon; the glyphs shipped are checked by icon-names.test. */
export const iconOf = (name: string) => name as IconName;

/** 0.371 → `37.1%`. */
export const percent = (part: number) =>
  `${Math.round(Math.min(1, Math.max(0, part)) * 1000) / 10}%`;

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
