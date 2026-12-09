/**
 * Money is always stored and computed as an integer number of minor units
 * (cents). Never use floats for amounts.
 *
 * The helpers live in `format/money.ts`; this module re-exports them under
 * their historical path and imports nothing else, so the two never cycle.
 */
export {
  type Cents,
  formatMoney,
  fromCents,
  toCents,
} from "./format/money";
