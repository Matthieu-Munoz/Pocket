/**
 * The names under Plan's pocket bar, as locked (plan/app.js `pocket()`,
 * plan.css `.sg>span`; FZ-01): one row, at most two lines. A part over
 * 34 % of the bar shows its name on one line ("Au fil du mois"); a
 * narrower one the two-line short form ("Au fil / du mois"). A line part
 * under 13 % hides its name (keeping the row's height), Épargne never;
 * Marge shows only over 14 %, at the bar's end. Safety: two names that
 * would still run into each other keep the one that matters most
 * (Marge, À date fixe, Au fil du mois, Épargne). Never a second row.
 */
export type SliceKind = "income" | "bill" | "spending" | "savings" | "margin";

/** The lock's thresholds, as shares of the bar. */
export const LONG_NAME = 0.34;
export const LINE_MIN = 0.13;
export const MARGIN_MIN = 0.14;

/** The blank kept between two names on the row, in px. */
export const LABEL_GAP = 8;

/** The name's lines, and whether the lock shows it at that share. */
export function labelLines(
  kind: SliceKind,
  name: string,
  ratio: number,
): { lines: string[]; shown: boolean } {
  if (kind === "margin") return { lines: [name], shown: ratio > MARGIN_MIN };
  const words = name.split(" ");
  const lines =
    kind === "savings" || ratio > LONG_NAME || words.length < 3
      ? [name]
      : [words.slice(0, 2).join(" "), words.slice(2).join(" ")];
  return { lines, shown: kind === "savings" || ratio >= LINE_MIN };
}

export type LabelBox = {
  kind: SliceKind;
  /** The part's start and width from the bar's start, in px. */
  start: number;
  width: number;
  /** The name's drawn width, in px. */
  label: number;
  /** Shown by the lock's rule. */
  shown: boolean;
};

export type LabelPlace = {
  /** How far the name moves back so it never runs past the bar's end. */
  shift: number;
  /** Hidden (its room kept): by the lock's rule, or to keep the row clear. */
  hidden: boolean;
};

const PRIORITY: readonly SliceKind[] = [
  "margin",
  "bill",
  "spending",
  "savings",
  "income",
];

export function placeLabels(
  parts: readonly LabelBox[],
  bar: number,
): LabelPlace[] {
  const boxes = parts.map((part, i) => {
    // Each name starts under its part; the last one ends at the bar's end.
    const last = i === parts.length - 1;
    const natural = last ? part.start + part.width - part.label : part.start;
    const x = Math.max(0, Math.min(natural, bar - part.label));
    return { x, end: x + part.label, shift: x - natural };
  });
  const kept: number[] = [];
  const order = parts
    .map((part, i) => i)
    .filter((i) => parts[i]?.shown)
    .sort(
      (a, b) =>
        PRIORITY.indexOf(parts[a]?.kind ?? "savings") -
        PRIORITY.indexOf(parts[b]?.kind ?? "savings"),
    );
  for (const i of order) {
    const box = boxes[i];
    if (!box) continue;
    const clear = kept.every((j) => {
      const other = boxes[j];
      return (
        !other ||
        box.end + LABEL_GAP <= other.x ||
        other.end + LABEL_GAP <= box.x
      );
    });
    if (clear) kept.push(i);
  }
  return boxes.map((box, i) => ({
    shift: box.shift,
    hidden: !kept.includes(i),
  }));
}
