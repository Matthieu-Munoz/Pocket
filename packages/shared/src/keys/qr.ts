// The pairing QR code's modules (docs/design/screens/pairing.md): the web and
// a new phone draw them as one SVG path on a light tile, whatever the theme.
// `uqr` makes the matrix; medium error correction, no border (the tile is
// the quiet zone).
import { encode } from "uqr";

export type QrMatrix = { size: number; dark: boolean[][] };

export function qrMatrix(text: string): QrMatrix {
  const { size, data } = encode(text, { ecc: "M", border: 0 });
  return { size, dark: data.map((row) => row.map(Boolean)) };
}

/** One SVG path in module units (viewBox `0 0 size size`), a rectangle per dark run of a row. */
export function qrPath(m: QrMatrix): string {
  const runs: string[] = [];
  m.dark.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      if (!row[x]) {
        x++;
        continue;
      }
      const start = x;
      while (x < row.length && row[x]) x++;
      const w = x - start;
      runs.push(`M${start} ${y}h${w}v1h-${w}z`);
    }
  });
  return runs.join(" ");
}
