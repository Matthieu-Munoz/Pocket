// How Plan's pocket names the parts of its bar (RC29, AP-04, AP-11; Plan
// lock `plan.css` `.sg > span`): each caption under its part, from the
// part's start (Marge at the bar's end), at the lock's caption size, on the
// lock's lines (a part up to a third of the bar on two lines, _À date_ /
// _fixe_; a wider one on one), never cut inside a word. A part too narrow
// for its caption (the lock's 13 %, Épargne's 10 %, Marge's 14 %), or a text
// size from 130 % (`stacksAt`), turns the captions into a legend under the
// bar: a swatch and the name, one line each. Either way every non-zero part
// is named once. The component also measures what it draws, and falls back
// to the legend when a caption reaches the next one or the bar's end
// (`captionsCollide`). Pure.
import type { PlanSlice } from "@pocket/shared";
import { stacksAt } from "../font-scale";

export type SplitCaption = {
  kind: PlanSlice["kind"];
  /** The caption's lines, each drawn whole on one line. */
  lines: string[];
  /** Where the part starts on the bar, 0..1. */
  start: number;
  /** Where the next part starts, 0..1: the caption's room. */
  end: number;
  align: "left" | "right";
};

export type SplitNames =
  | { kind: "captions"; captions: SplitCaption[] }
  | { kind: "legend"; items: { kind: PlanSlice["kind"]; label: string }[] };

/** Shares of the bar, from the lock. */
const SHARE = {
  /** Up to this share, a caption takes two lines (the lock's 34 %). */
  twoLinesUpTo: 0.34,
};
/** The least share a part needs for its caption (the lock's thresholds). */
const LEAST = new Map<PlanSlice["kind"], number>([
  ["bill", 0.13],
  ["spending", 0.13],
  ["savings", 0.1],
  ["margin", 0.14],
]);

/** _À date fixe_ → _À date_ / _fixe_: the most even cut between words. */
export function captionLines(label: string): string[] {
  const words = label.split(" ");
  if (words.length < 2) return [label];
  let best = [label];
  let longest = Number.POSITIVE_INFINITY;
  for (let k = 1; k < words.length; k++) {
    const lines = [words.slice(0, k).join(" "), words.slice(k).join(" ")];
    const widest = Math.max(...lines.map((l) => l.length));
    if (widest < longest) {
      longest = widest;
      best = lines;
    }
  }
  return best;
}

/** The legend: the parts the bar draws (a part at 0 has no segment). */
export function splitLegend(slices: PlanSlice[]): SplitNames {
  return {
    kind: "legend",
    items: slices
      .filter((s) => s.amount > 0)
      .map((s) => ({ kind: s.kind, label: s.label })),
  };
}

export function splitCaptions(
  slices: PlanSlice[],
  fontScale: number,
): SplitNames {
  const shown = slices.filter((s) => s.amount > 0);
  const legend = splitLegend(slices);
  if (
    stacksAt(fontScale) ||
    shown.some((s) => s.ratio < (LEAST.get(s.kind) ?? 0))
  )
    return legend;
  let start = 0;
  const captions = shown.map((s) => {
    const caption: SplitCaption = {
      kind: s.kind,
      lines:
        s.kind === "margin" || s.ratio > SHARE.twoLinesUpTo
          ? [s.label]
          : captionLines(s.label),
      start,
      end: start + s.ratio,
      align: s.kind === "margin" ? "right" : "left",
    };
    start += s.ratio;
    return caption;
  });
  return { kind: "captions", captions };
}

/**
 * The measured check: with each caption's drawn width, does one reach the
 * next caption, or run past the bar's own end (the last caption, when there
 * is no margin)? Either cuts a word, so the bar takes the legend instead.
 */
export function captionsCollide(
  captions: SplitCaption[],
  width: number,
  drawn: Partial<Record<PlanSlice["kind"], number>>,
  gap: number,
): boolean {
  const edges = captions.map((c) => {
    const w = drawn[c.kind] ?? 0;
    return c.align === "right"
      ? { left: width - w, right: width }
      : { left: c.start * width, right: c.start * width + w };
  });
  return edges.some((e, i) => {
    if (e.left < 0 || e.right > width) return true;
    const next = edges[i + 1];
    return next !== undefined && e.right + gap > next.left;
  });
}
