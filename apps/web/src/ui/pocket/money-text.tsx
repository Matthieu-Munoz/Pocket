import {
  type Cents,
  type CentsMode,
  formatMoney,
  type SignMode,
  spokenMoney,
} from "@pocket/shared";
import type { ReactNode } from "react";
import { CrossFade } from "@/ui/system/cross-fade";
import { cx } from "@/ui/system/cx";

export type AmountStyle = "display" | "title" | "body" | "small" | "caption";

const SIZE: Record<AmountStyle, string> = {
  display: "text-amount-display",
  title: "text-amount-title",
  body: "text-amount-body",
  small: "text-amount-small",
  caption: "text-amount-caption",
};

/**
 * On a phone at 200 % zoom (under 300px) the big styles step down with the
 * window, so an amount is never cut.
 */
const ZOOMED: Partial<Record<AmountStyle, string>> = {
  display: "max-narrow:text-[length:min(var(--text-amount-display),13vw)]",
  title: "max-narrow:text-[length:min(var(--text-amount-title),9.5vw)]",
};

/**
 * Pencil is the style's weight plus the pencil modifier (−50: 03-typography
 * § Pencil and ink), emitted by the tokens build per style.
 */
const PENCIL_WEIGHT: Record<AmountStyle, string> = {
  display: "font-(--pencil-amount-display-font-weight)",
  title: "font-(--pencil-amount-title-font-weight)",
  body: "font-(--pencil-amount-body-font-weight)",
  small: "font-(--pencil-amount-small-font-weight)",
  caption: "font-(--pencil-amount-caption-font-weight)",
};

export type MoneyTextProps = {
  cents: Cents;
  /** `plain`: real amount, ink, upright. `pencil`: planned, slanted, `pocket.pencil`. */
  style?: "plain" | "pencil";
  size?: AmountStyle;
  /**
   * pocket-components § Money, Sign modes; `cents` is signed as money moves
   * (negative out). `negativeOnly` (default): − below zero. `ledger`: − out,
   * + in. `spending`: out unsigned, in with +. `none`: never signed.
   */
  sign?: SignMode;
  /**
   * pocket-components § Money, Cents modes. Default: `always` for real
   * amounts, `hideZero` for planned ones; `euro` (rounded, no `€`) in the
   * year grid and charts only.
   */
  centsMode?: CentsMode;
  /** A total row's amount (`TotalRow`, audit X1): weight 600, pencil or ink. */
  strong?: boolean;
  /** Inside a row whose own label already speaks the amount: no separate spoken text. */
  inRow?: boolean;
  /**
   * A figure that cross-fades in place when it changes (06-motion § Other
   * changes), with the month it belongs to, if any. By default, inside
   * `SettlingAmounts` (Plan, Activité); `false`: never.
   */
  settles?: boolean | string;
  className?: string;
};

/**
 * One amount of money, from integer cents (pocket-components § Money):
 * tabular figures, never wrapped, spoken as _1234 euros 56_ (_prévus_ for
 * planned amounts).
 */
export function MoneyText({
  cents,
  style = "plain",
  size = "body",
  sign = "negativeOnly",
  centsMode,
  strong = false,
  inRow = false,
  settles,
  className,
}: MoneyTextProps) {
  const pencil = style === "pencil";
  const mode = centsMode ?? (pencil ? "hideZero" : "always");
  const text = formatMoney(cents, {
    sign,
    centsMode: mode,
  });
  const classes = cx(
    SIZE[size],
    strong && "font-semibold",
    pencil
      ? cx("num-pencil text-pencil", !strong && PENCIL_WEIGHT[size])
      : "num-ink text-ink",
    ZOOMED[size],
    className,
  );
  const drawn =
    settles === false ? (
      text
    ) : (
      <CrossFade text={text} scope={settles === true ? "" : settles} />
    );
  if (inRow) return <span className={classes}>{drawn}</span>;
  return (
    <span className={classes}>
      <span aria-hidden>{drawn}</span>
      <span className="sr-only">
        {spokenMoney(cents, { planned: pencil, sign, centsMode: mode })}
      </span>
    </span>
  );
}

/**
 * An amount as `formatMoney` writes it: an optional sign, digits grouped by
 * U+202F, optional cents, then U+00A0 €.
 */
const MONEY = /[−+]?\d{1,3}(?: \d{3})*(?:,\d{2})? €/g;
const SEPARATOR = /( )/;

export type MoneyInTextPart = { text: string; money: boolean };

/** Running text cut into its amounts and the words between them, in order. */
export function moneyInTextParts(text: string): MoneyInTextPart[] {
  const parts: MoneyInTextPart[] = [];
  let at = 0;
  for (const match of text.matchAll(MONEY)) {
    const start = match.index ?? 0;
    if (start > at) parts.push({ text: text.slice(at, start), money: false });
    parts.push({ text: match[0], money: true });
    at = start + match[0].length;
  }
  if (at < text.length) parts.push({ text: text.slice(at), money: false });
  return parts;
}

/**
 * Each U+202F in its own `.money-sep` span (globals.css), the character
 * kept; `at` is where `text` starts in the whole string (the keys).
 */
function widened(text: string, at: number) {
  let offset = at;
  return text.split(SEPARATOR).map((piece) => {
    const start = offset;
    offset += piece.length;
    return piece === " " ? (
      <span key={start} className="money-sep">
        {piece}
      </span>
    ) : (
      piece
    );
  });
}

/**
 * One amount drawn in proportional figures (a pocket's total): each U+202F
 * widened like `MoneyInText`'s, the character kept.
 */
export function wideSeparators(text: string): ReactNode {
  return text.includes("\u202f") ? widened(text, 0) : text;
}

/**
 * Text with amounts in it (a meta line, a result sentence), from strings
 * `formatMoney` built. Google Sans Flex draws U+202F 0,12 em wide in running
 * text's proportional figures, so _1 800,00 €_ reads _1800,00 €_; each
 * separator is widened on screen, 0,3 em of blank at least (audit R3), and
 * stays U+202F in the text (03-typography § Money). `pencil`: the amounts are slanted
 * (`num-pencil`, whose tabular figures already draw it 0,16 em wide), the
 * words stay upright; the colour comes from the parent.
 */
export function MoneyInText({
  text,
  pencil = false,
}: {
  text: string;
  pencil?: boolean;
}) {
  let offset = 0;
  return moneyInTextParts(text).map((part) => {
    const at = offset;
    offset += part.text.length;
    if (!part.money) return part.text;
    if (pencil)
      return (
        <span key={at} className="num-pencil">
          <CrossFade text={part.text} />
        </span>
      );
    return widened(part.text, at);
  });
}
