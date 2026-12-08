// How a Plan row draws its meta (pocket-components § Line row, Meta icons):
// each icon right after the words it stands for. The mode's icon (`bolt`,
// `schedule`) follows _automatique_ / _à valider_, so when the bounds come
// after the mode the text splits around it; once the mode segment drops to
// fit, its icon is the one left at the end of the summary. Flags follow the
// text. The text itself comes from `lineMeta` in `@pocket/shared`.
import {
  fitSegments,
  joinSegments,
  type LineMeta,
  type LineMetaIcon,
} from "@pocket/shared";

const MODE_ICONS: ReadonlySet<LineMetaIcon> = new Set(["bolt", "schedule"]);

export type MetaParts = {
  /** The text up to and including the mode words (or all of it). */
  lead: string;
  /** Drawn right after `lead`, when the mode words show. */
  modeIcon: LineMetaIcon | null;
  /** The text after the mode (_, jusqu’à mars 2028_), or "". */
  rest: string;
  /** Icons after the whole text. */
  icons: LineMetaIcon[];
};

/** `meta` with `drop` schedule segments dropped (bounds, mode, day, months). */
export function metaParts(meta: LineMeta, drop: number): MetaParts {
  const modeIcons = meta.icons.filter((i) => MODE_ICONS.has(i));
  const flags = meta.icons.filter((i) => !MODE_ICONS.has(i));
  if (!meta.segments)
    return { lead: meta.text, modeIcon: null, rest: "", icons: meta.icons };
  const kept = fitSegments(meta.segments, drop);
  const mode = kept.findIndex((s) => s.kind === "mode");
  if (mode < 0)
    return {
      lead: joinSegments(kept),
      modeIcon: null,
      rest: "",
      icons: [...modeIcons, ...flags],
    };
  return {
    lead: joinSegments(kept.slice(0, mode + 1)),
    modeIcon: modeIcons[0] ?? null,
    rest: kept
      .slice(mode + 1)
      .map((s) => `, ${s.text}`)
      .join(""),
    icons: flags,
  };
}
