// How Plan's pocket names the parts of its bar (RC29, AP-04, AP-11, FP-01;
// Plan lock `plan.css` `.sg > span`): each caption under its part, from the
// part's start (Marge at the bar's end), at the lock's caption size, a part
// up to a third of the bar on two lines (_À date_ / _fixe_, _Au fil_ / _du
// mois_), a wider one on one, never cut inside a word. There is no dot
// legend (D16.13): a caption that would reach its neighbour or the bar's end
// is moved along the bar instead (`placeCaptions`), at any value and any
// text size. Every non-zero part is named once. Pure.
import type { PlanSlice } from "@pocket/shared";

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

export type SplitNames = { kind: "captions"; captions: SplitCaption[] };

/** Up to this share, a caption takes two lines (the lock's 34 %). */
const SHARE = { twoLinesUpTo: 0.34 };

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

export function splitCaptions(slices: PlanSlice[]): SplitNames {
  const shown = slices.filter((s) => s.amount > 0);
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
 * Where each caption's left edge goes, in px, from its drawn width: at its
 * part's start (Marge flush to the bar's end), pushed right past a neighbour
 * it would touch, then pulled back from the bar's end so the last one ends
 * inside it. A caption that does not fit its part aligns to the end of the
 * room instead of overlapping.
 */
export function placeCaptions(
  captions: SplitCaption[],
  width: number,
  drawn: Partial<Record<PlanSlice["kind"], number>>,
  gap: number,
): number[] {
  const w = captions.map((c) => drawn[c.kind] ?? 0);
  const left = captions.map((c, i) =>
    c.align === "right" ? width - (w[i] ?? 0) : c.start * width,
  );
  for (let i = 1; i < left.length; i++) {
    const prev = (left[i - 1] ?? 0) + (w[i - 1] ?? 0) + gap;
    if ((left[i] ?? 0) < prev) left[i] = prev;
  }
  for (let i = left.length - 1; i >= 0; i--) {
    const room = i === left.length - 1 ? width : (left[i + 1] ?? 0) - gap;
    const fit = room - (w[i] ?? 0);
    if ((left[i] ?? 0) > fit) left[i] = Math.max(0, fit);
  }
  return left;
}
