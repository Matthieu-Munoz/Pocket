// The sync status as the header's range-line segment (bars spec § Sync
// status in the range line; B7): what it says (`rangeSyncView`), the sheet
// _Pas encore envoyées_ it opens when something is queued or failed, and
// the polite announcement on going offline or failing, as the app-bar icon
// made before. The header draws the segment; this hook gives it the words,
// the tap and the sheet to mount.
import { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo } from "react-native";
import type { LocalData } from "@/data/local";
import { useSyncStatus } from "@/data/sync";
import { fetchedTransaction, hiddenFetched } from "../activity/useOlderMonth";
import { useSessionSet } from "../session-store";
import { SyncSheet } from "./SyncSheet";
import {
  pendingRows,
  type RangeSyncView,
  rangeSyncView,
  syncCounts,
  syncSheetOpen,
  syncStatusView,
} from "./sync-status";

export type RangeSync = {
  view: RangeSyncView | null;
  /** Opens _Pas encore envoyées_ (only when `view.opensSheet`). */
  open: (() => void) | null;
  /** The sheet while it's open; mount it anywhere in the screen. */
  sheet: React.ReactNode;
};

export function useRangeSync(data: LocalData | null): RangeSync {
  const status = useSyncStatus();
  const delivery = data?.delivery ?? {};
  // Counted in transactions, as the sheet lists them.
  const counted = syncCounts(status, delivery);
  const view = data ? rangeSyncView(counted) : null;
  const [sheet, setSheet] = useState(false);

  // Polite announcements: going offline, a failure (the full words).
  const announced = useRef(status.state);
  useEffect(() => {
    const before = announced.current;
    announced.current = status.state;
    if (before === status.state) return;
    const words = syncStatusView(counted)?.label;
    if (words && (status.state === "offline" || status.state === "failed"))
      AccessibilityInfo.announceForAccessibility(words);
  }, [status.state, counted]);

  const hidden = useSessionSet(hiddenFetched);
  const rows = useMemo(
    () =>
      data
        ? pendingRows(
            data.transactions,
            data.delivery,
            fetchedTransaction,
            hidden,
          )
        : [],
    [data, hidden],
  );
  // Open while a retry sends; closes once there's nothing left to list.
  useEffect(() => {
    if (sheet && !syncSheetOpen(sheet, rows.length, status)) setSheet(false);
  }, [sheet, rows.length, status]);

  return {
    view,
    open: view?.opensSheet ? () => setSheet(true) : null,
    sheet:
      sheet && data ? (
        <SyncSheet
          data={data}
          rows={rows}
          status={status}
          onClose={() => setSheet(false)}
        />
      ) : null,
  };
}
