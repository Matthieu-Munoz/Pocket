// What a Plan row shows and says, from @pocket/shared's one implementation
// (lineMeta, spokenLineLabel), and how the web draws the meta: the mode's
// icon right after the mode words, the flags at the end (Line row § Variants,
// Plan). Pure: no React.
import {
  fitSegments,
  joinSegments,
  type LineMeta,
  type LineMetaIcon,
  lineMeta,
  type MonthKey,
  type PlanLineText,
  type ScheduleContext,
  spokenLineLabel,
} from "@pocket/shared";
import type { PlanRow } from "./plan-view";

export type MetaPiece =
  | { kind: "text"; text: string }
  | { kind: "icon"; icon: LineMetaIcon };

const MODE_ICONS: readonly LineMetaIcon[] = ["bolt", "schedule"];

/** The shared row text: PlanRow's amount includes the carry, PlanLineText's `planned` doesn't. */
export function planLineText(row: PlanRow, month: MonthKey): PlanLineText {
  return {
    line: row.line,
    month,
    planned: row.amount - row.carried,
    override: row.override,
    carried: row.carried,
    archived: row.archived,
  };
}

/** The row's meta and its one spoken sentence. */
export function rowText(
  row: PlanRow,
  ctx: ScheduleContext,
): { meta: LineMeta; label: string } {
  const text = planLineText(row, ctx.month);
  return { meta: lineMeta(text, ctx), label: spokenLineLabel(text, ctx) };
}

/**
 * The meta as text and icons in reading order, with `drop` schedule segments
 * dropped to fit: the mode icon follows the mode words while they show, and
 * stays after the text once they drop; flags come last.
 */
export function metaPieces(meta: LineMeta, drop: number): MetaPiece[] {
  const first = meta.icons[0];
  const mode = first && MODE_ICONS.includes(first) ? first : null;
  const flags = mode ? meta.icons.slice(1) : meta.icons;
  const icons = (list: readonly LineMetaIcon[]): MetaPiece[] =>
    list.map((icon) => ({ kind: "icon", icon }));

  if (!meta.segments) {
    return [{ kind: "text", text: meta.text }, ...icons(meta.icons)];
  }
  const kept = fitSegments(meta.segments, drop);
  const text = joinSegments(kept);
  const at = kept.findIndex((s) => s.kind === "mode");
  if (!mode || at < 0) {
    return [{ kind: "text", text }, ...icons(mode ? [mode, ...flags] : flags)];
  }
  const head = joinSegments(kept.slice(0, at + 1)).length;
  const pieces: MetaPiece[] = [
    { kind: "text", text: text.slice(0, head) },
    { kind: "icon", icon: mode },
  ];
  if (head < text.length) pieces.push({ kind: "text", text: text.slice(head) });
  return [...pieces, ...icons(flags)];
}
