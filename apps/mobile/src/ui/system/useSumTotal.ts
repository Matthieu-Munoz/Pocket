// What the line under an amount says while a sum is in it (`12+3,50`): its
// total, kept while the next term isn't there yet (the shared `sumTotal`).
import { type Cents, spokenMoney, sumTotal } from "@pocket/shared";
import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

/** A pause in typing this long announces the total, as Add's amount. */
const ANNOUNCE_AFTER_MS = 600;

export function useSumTotal(text: string): Cents | null {
  const [seen, setSeen] = useState(() => ({
    text,
    total: sumTotal(text, null),
  }));
  if (seen.text === text) return seen.total;
  const total = sumTotal(text, seen.total);
  setSeen({ text, total });
  return total;
}

/** Says the total once the typing pauses, where the field doesn't itself. */
export function useSaidTotal(total: Cents | null) {
  useEffect(() => {
    if (total === null) return;
    const timer = setTimeout(
      () => AccessibilityInfo.announceForAccessibility(spokenMoney(total)),
      ANNOUNCE_AFTER_MS,
    );
    return () => clearTimeout(timer);
  }, [total]);
}
