// The end-of-month sentence as TalkBack says it (D9): the shared parts, each
// bold amount read in words from its cents instead of its shown text.
import {
  type Cents,
  endOfMonthParts,
  type Outlook,
  spokenMoney,
} from "@pocket/shared";

type Month = Pick<Outlook["months"][number], "aside" | "debt" | "loans">;

/** _À la fin du mois : 6833 euros 36 de côté, …_; null when it says nothing. */
export function endOfMonthSpoken(month: Month): string | null {
  const parts = endOfMonthParts(month);
  if (!parts) return null;
  // The bold parts, in order: what is set aside, then what is left to repay.
  const amounts = [month.aside, month.debt].filter((a) => a !== 0);
  let next = 0;
  return parts
    .map((p) =>
      p.strong ? spokenMoney((amounts[next++] ?? 0) as Cents) : p.text,
    )
    .join("");
}
