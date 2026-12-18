// How Plan's pocket names the parts of its bar (RC29, AP-04, AP-11, FP-01;
// Plan lock `plan.css` `.sg > span`): each caption under its part, from the
// part's start (Marge at the bar's end), at the lock's caption size, a part
// up to a third of the bar on two lines (_À date_ / _fixe_, _Au fil_ / _du
// mois_), a wider one on one, never cut inside a word. There is no dot
// legend (D16.13): a caption that doesn't fit its part goes to a row under,
// still under its part, and the last aligns to the bar's end
// (`placeCaptions`, FV-01), at any value and any text size. Every non-zero
// part is named once. Pure.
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

export type PlacedCaption = {
  /** The caption's left edge, px from the bar's start. */
  left: number;
  /** Its row under the bar: 0 under the parts, 1 and on a stagger under. */
  row: number;
};

/**
 * Where each caption goes (FV-01), from its drawn width: under its part,
 * from the part's start, on the first row it doesn't touch a gap apart.
 * A caption that doesn't fit its part goes to a row under (still under its
 * part, never moved along); the last one aligns to the bar's end instead
 * (Marge always). Every caption stays inside the bar; two on one row never
 * share an x, so none runs into another.
 */
export function placeCaptions(
  captions: SplitCaption[],
  width: number,
  drawn: Partial<Record<PlanSlice["kind"], number>>,
  gap: number,
): PlacedCaption[] {
  /** Each row's right edge so far. */
  const rows: number[] = [];
  return captions.map((c, i) => {
    const w = drawn[c.kind] ?? 0;
    const last = i === captions.length - 1;
    const start = c.align === "right" ? width - w : c.start * width;
    const left = Math.max(0, Math.min(start, width - w));
    const fits = last || start + w <= c.end * width;
    let row = fits ? 0 : 1;
    while ((rows[row] ?? Number.NEGATIVE_INFINITY) + gap > left) row++;
    for (let r = rows.length; r < row; r++) rows[r] = Number.NEGATIVE_INFINITY;
    rows[row] = left + w;
    return { left, row };
  });
}
