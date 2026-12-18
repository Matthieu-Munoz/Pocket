// How Plan's pocket names the parts of its bar (FZ-01; Plan lock `app.js`
// and `plan.css` `.sg > span`): ONE row under the bar, each caption under its
// part from the part's start (Marge at the bar's end), at most two lines: a
// part over 34 % shows the long name on one line, a narrower one the
// two-line short form (_À date_ / _fixe_, _Au fil_ / _du mois_). A line part
// under 13 % hides its caption (Épargne never), Marge shows over 14 %. If
// two visible captions would still overlap, the lower priority is hidden.
// Never a second row, never a dot legend (`placeCaptions`). Pure.
import type { PlanSlice } from "@pocket/shared";

export type SplitCaption<K extends string = PlanSlice["kind"]> = {
  kind: K;
  /** The caption's lines, each drawn whole on one line. */
  lines: string[];
  /** Where the part starts on the bar, 0..1. */
  start: number;
  /** Where the next part starts, 0..1: the caption's room. */
  end: number;
  align: "left" | "right";
  /** The lock hides it: a line part under 13 % (not Épargne), Marge up to 14 %. */
  hidden?: boolean;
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
      hidden:
        s.kind === "margin"
          ? s.ratio <= 0.14
          : s.kind !== "savings" && s.ratio < 0.13,
    };
    start += s.ratio;
    return caption;
  });
  return { kind: "captions", captions };
}

export type PlacedCaption = {
  /** The caption's left edge, px from the bar's start. */
  left: number;
  /** Always the one row under the bar (FZ-01). */
  row: 0;
  /** Hidden (kept in the row so its height holds): too narrow a part, or
   * it would run into a caption of higher priority. */
  hidden: boolean;
};

/** Who wins when two visible captions would overlap. */
const PRIORITY: PlanSlice["kind"][] = ["margin", "bill", "spending", "savings"];

/**
 * Where each caption goes (FZ-01, the lock's one row): under its part from
 * the part's start, Marge at the bar's end, inside the bar. A caption the
 * lock hides stays hidden; if two visible ones would still overlap (a gap
 * apart), the lower priority is hidden (Marge, À date fixe, Au fil du mois,
 * Épargne). Never a second row.
 */
export function placeCaptions<K extends string = PlanSlice["kind"]>(
  captions: SplitCaption<K>[],
  width: number,
  drawn: Partial<Record<K, number>>,
  gap: number,
  priority: readonly string[] = PRIORITY,
  parts = captions.length,
): PlacedCaption[] {
  // Yoga gives every part its least width (as wide as a gap), then shares
  // out what the gaps leave: a caption starts exactly where its part does.
  const shared = width - (2 * parts - 1) * gap;
  const out: PlacedCaption[] = captions.map((c, i) => {
    const w = drawn[c.kind] ?? 0;
    const start =
      c.align === "right" ? width - w : c.start * shared + i * 2 * gap;
    return {
      left: Math.max(0, Math.min(start, width - w)),
      row: 0,
      hidden: c.hidden === true,
    };
  });
  const rank = (k: K) => {
    const r = priority.indexOf(k);
    return r < 0 ? priority.length : r;
  };
  const kept: number[] = [];
  captions
    .map((c, i) => ({ c, i }))
    .sort((a, b) => rank(a.c.kind) - rank(b.c.kind))
    .forEach(({ c, i }) => {
      const at = out[i];
      if (!at || at.hidden) return;
      const w = drawn[c.kind] ?? 0;
      const clash = kept.some((j) => {
        const o = out[j];
        const ow = drawn[captions[j]?.kind as K] ?? 0;
        return (
          o !== undefined &&
          at.left < o.left + ow + gap &&
          o.left < at.left + w + gap
        );
      });
      if (clash) at.hidden = true;
      else kept.push(i);
    });
  return out;
}
