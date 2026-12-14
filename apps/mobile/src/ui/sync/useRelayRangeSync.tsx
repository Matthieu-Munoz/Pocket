// The relay's sync status as the header's range-line segment (bars spec
// § Sync status in the range line), for the screens on the local store:
// the words (`relayRangeView`), the tap that opens _Pas encore envoyées_,
// and the polite announcement on going offline or failing. The LC lanes
// use it in place of `useRangeSync`.
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo } from "react-native";
import { useRelaySync } from "@/data/local-store";
import { RelaySyncSheet } from "./RelaySyncSheet";
import { relayRangeView, relayStatusWords } from "./relay-status";
import type { RangeSync } from "./useRangeSync";

export function useRelayRangeSync(): RangeSync {
  const status = useRelaySync();
  const view = relayRangeView(status);
  const [sheet, setSheet] = useState(false);

  const announced = useRef(status.state);
  useEffect(() => {
    const before = announced.current;
    announced.current = status.state;
    if (before === status.state) return;
    const words = relayStatusWords(status);
    if (words && (status.state === "offline" || status.state === "failed"))
      AccessibilityInfo.announceForAccessibility(words);
  }, [status]);

  // Closes once nothing is left to say.
  const empty = status.outbox === 0 && status.quarantine === 0;
  useEffect(() => {
    if (sheet && empty && status.state !== "failed") setSheet(false);
  }, [sheet, empty, status.state]);

  return {
    view,
    open: view?.opensSheet ? () => setSheet(true) : null,
    sheet: sheet ? (
      <RelaySyncSheet status={status} onClose={() => setSheet(false)} />
    ) : null,
  };
}
