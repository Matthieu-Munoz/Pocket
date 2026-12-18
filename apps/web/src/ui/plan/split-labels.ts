/**
 * Where the names under Plan's pocket bar go (D16.13, FV-01): never two
 * names on the same x. A name sits under its part, wrapping by words; one
 * whose longest word is wider than its part moves to a row under it (a
 * stagger, no tick), or, the last one, aligns to the bar's end. All sizes
 * in px, measured from the page.
 */
export type LabelBox = {
  /** The part's start and width, from the bar's start. */
  start: number;
  width: number;
  /** The name's longest word (min-content) and one-line (max-content) widths. */
  min: number;
  max: number;
};

export type LabelPlace = {
  /** 0 under the parts, then the stagger rows. */
  row: number;
  /** Its start from the bar's start, and the width it takes. */
  x: number;
  width: number;
  /** Row 0: it wraps inside its part. Else one line, as wide as it is. */
  inPart: boolean;
};

/** The blank kept between two names on one row. */
export const LABEL_GAP = 8;

function free(
  taken: readonly [number, number][] | undefined,
  from: number,
  to: number,
) {
  return !taken?.some(([a, b]) => from < b + LABEL_GAP && a < to + LABEL_GAP);
}

export function placeLabels(
  parts: readonly LabelBox[],
  bar: number,
): LabelPlace[] {
  const rows: [number, number][][] = [];
  const take = (row: number, from: number, to: number) => {
    rows[row] ??= [];
    rows[row].push([from, to]);
  };
  return parts.map((part, i) => {
    const last = i === parts.length - 1;
    if (part.min <= part.width) {
      // It fits its part, wrapped by words if needed; the last ends at the
      // bar's end.
      const width = Math.min(part.max, part.width);
      const x = last ? part.start + part.width - width : part.start;
      take(0, x, x + width);
      return { row: 0, x, width, inPart: true };
    }
    const width = Math.min(part.max, bar);
    // The last aligns to the bar's end; another starts under its part,
    // drawn back only as far as the bar's end needs.
    const x = last
      ? bar - width
      : Math.max(0, Math.min(part.start, bar - width));
    let row = last ? 0 : 1;
    while (!free(rows[row], x, x + width)) row++;
    take(row, x, x + width);
    return { row, x, width, inPart: false };
  });
}
