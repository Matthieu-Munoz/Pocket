import {
  type Cents,
  type CentsMode,
  formatMoney,
  type SignMode,
  spokenMoney,
} from "@pocket/shared";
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
  /** Inside a row whose own label already speaks the amount: no separate spoken text. */
  inRow?: boolean;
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
  inRow = false,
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
    pencil
      ? cx("num-pencil text-pencil", PENCIL_WEIGHT[size])
      : "num-ink text-ink",
    className,
  );
  if (inRow) return <span className={classes}>{text}</span>;
  return (
    <span className={classes}>
      <span aria-hidden>{text}</span>
      <span className="sr-only">
        {spokenMoney(cents, { planned: pencil, sign, centsMode: mode })}
      </span>
    </span>
  );
}
