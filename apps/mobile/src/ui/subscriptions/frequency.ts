// What TalkBack says after a renewal's amount: the shown suffix (`renewals`'
// _/an_, _ / 3 mois_, _ une fois_) in words, so the slash is never read
// (_129 euros prévus par an_). Monthly and weekly lines show none.
import type { Frequency } from "@pocket/shared";
import { SUBSCRIPTIONS_SPOKEN } from "./copy";

export function spokenFrequency(frequency: Frequency): string {
  if (frequency === "yearly") return SUBSCRIPTIONS_SPOKEN.perYear;
  if (frequency === "once") return SUBSCRIPTIONS_SPOKEN.once;
  const months = /^every(\d+)$/.exec(frequency)?.[1];
  return months ? SUBSCRIPTIONS_SPOKEN.everyMonths(months) : "";
}
