// Overspending reads as overspending (owner test round 2, item 7, option a:
// docs/superpowers/plans/2026-12-11-owner-test-round-2.md § Approved designs
// › Item 7). Four neutral cues that agree, on both apps: an ink hatch, a
// bulging overspend segment, a taller plan mark and a `+20 €` tag beside the
// figures; the sentence in ink with a hatch swatch. No red, no warm accent.
//
// The words come from here so web and Android say the same thing; the
// geometry below has no token (the plan names it in dp) and both apps draw
// from these numbers. Colors stay tokens: `pocket.over` on
// `pocket.overTrack`, `pocket.onBrand` on the hero.
import { type Cents, formatMoney, spokenMoney } from "../format/money";

/**
 * The tag on the trailing column's second line, before _sur 60 €_: `+20 €`,
 * `+0,50 €`, `+1 234,56 €`. Null when nothing is over. Not spoken on its own:
 * the row's label already says _20 euros de plus que prévu_.
 */
export function overTag(over: Cents): string | null {
  return over > 0 ? formatMoney(over, { sign: "ledger" }) : null;
}

/**
 * Add's line choice (quick add's screen 2), a line over its plan: the tag
 * after the hatch swatch, _20 € de plus_, in place of _−20 €_; spoken
 * _20 euros de dépassement_, as the snackbar after the save says it.
 * Null when nothing is over (the row says _reste 13 €_).
 */
export function overChoice(
  over: Cents,
): { text: string; spoken: string } | null {
  if (over <= 0) return null;
  return {
    text: `${formatMoney(over)} de plus`,
    spoken: `${spokenMoney(over)} de dépassement`,
  };
}

/** The line bar's overspend hatch: `pocket.over` stripes on `pocket.overTrack`, 2dp lines every 5dp, 135°. */
export const OVER_HATCH = { angle: 135, line: 2, period: 5 } as const;

/**
 * The hero's negative swipe: `pocket.onBrand` stripes at 38 % on the blue,
 * 2.5dp every 7dp, with a 2dp `pocket.onBrand` outline at 55 %.
 */
export const OVER_HERO_HATCH = {
  angle: 135,
  line: 2.5,
  period: 7,
  alpha: 0.38,
  outline: 2,
  outlineAlpha: 0.55,
} as const;

/** The plan mark: 2dp wide (`size.planMark` tall), a 1.5dp halo in the page colour (`surface`). */
export const PLAN_MARK = { width: 2, halo: 1.5 } as const;

/**
 * The sentence's hatch swatch (12dp, `space.3`) has a 3dp corner, and the
 * tag a 1dp vertical padding: no token holds either.
 */
export const OVER_SWATCH_CORNER = 3;
export const OVER_TAG_PADDING_Y = 1;
