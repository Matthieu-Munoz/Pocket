// Shapes and colors of the animated splash, from the static splash's own
// sources (scripts/brand/build.py via SPLASH_MARK, and the tokens) so the
// first animated frame is the native splash exactly.
import { SPLASH_MARK } from "@pocket/shared";
import { colors, pocket } from "@pocket/tokens";

const [FX, FY] = SPLASH_MARK.barFrom;
const [TX, TY] = SPLASH_MARK.barTo;
const CX = (FX + TX) / 2;
const CY = (FY + TY) / 2;
const LENGTH = Math.hypot(TX - FX, TY - FY);
const COS = (TX - FX) / LENGTH;
const SIN = (TY - FY) / LENGTH;
const H = SPLASH_MARK.barHeight;
const R = SPLASH_MARK.barRadius;

function r3(v: number): number {
  "worklet";
  return Math.round(v * 1000) / 1000;
}

/**
 * The bar from `from` to `to` (fractions of its length, from the left end) as
 * an SVG path: the rounded rectangle of scripts/brand/build.py
 * (`rounded_rect_path`), cut at both ends. `barPath(0, 1)` is the static bar.
 * Empty when nothing is drawn.
 */
export function barPath(from: number, to: number): string {
  "worklet";
  if (to - from <= 0.0005) return "";
  const x0 = -LENGTH / 2 + from * LENGTH;
  const x1 = -LENGTH / 2 + to * LENGTH;
  const rx = Math.min(R, (x1 - x0) / 2);
  const y0 = -H / 2;
  const y1 = H / 2;
  const local: [number, number][] = [
    [x0 + rx, y0],
    [x1 - rx, y0],
    [x1, y0 + rx],
    [x1, y1 - rx],
    [x1 - rx, y1],
    [x0 + rx, y1],
    [x0, y1 - rx],
    [x0, y0 + rx],
  ];
  const p = local.map(
    ([x, y]) => `${r3(CX + x * COS - y * SIN)} ${r3(CY + x * SIN + y * COS)}`,
  );
  const a = `A${r3(rx)} ${r3(rx)} 0 0 1 `;
  return `M${p[0]}L${p[1]}${a}${p[2]}L${p[3]}${a}${p[4]}L${p[5]}${a}${p[6]}L${p[7]}${a}${p[0]}Z`;
}

/** The static splash's colors (app.json `expo-splash-screen`, splash-icon.svg). */
export const SPLASH_COLORS = {
  background: { light: pocket.light.brand, dark: colors.dark.surface },
  pocket: colors.light.onPrimary,
  /** The bar and the coin: Surligneur. */
  highlight: colors.light.tertiaryContainer,
} as const;
