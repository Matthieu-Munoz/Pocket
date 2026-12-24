"use client";

import { SYNC_SHEET_COPY, syncSheetOpens, syncSheetView } from "@pocket/shared";
import { useEffect, useState } from "react";
import { ObjectSheet } from "@/ui/objects/sheet";
import { Button } from "@/ui/system/button";
import { Icon } from "@/ui/system/icon";
import { useSyncStatus } from "./sync-status";
import { useSyncRetry } from "./use-sync-retry";

/**
 * _Pas encore envoyées_ (sync.md § Status sheet), as the phone has it: how
 * many changes wait, the records kept aside, and _Réessayer_ once a sync
 * failed. It closes by itself when nothing is left to say.
 */
export function SyncSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const status = useSyncStatus();
  const retry = useSyncRetry();
  const [retrying, setRetrying] = useState(false);
  const says = syncSheetOpens(status);
  useEffect(() => {
    if (open && !says) onClose();
  }, [open, says, onClose]);
  const view = syncSheetView(status);
  const again = () => {
    if (retrying) return;
    setRetrying(true);
    void retry().then(() => setRetrying(false));
  };
  return (
    <ObjectSheet open={open && says} onClose={onClose} title={view.title}>
      <ul className="flex flex-col">
        {view.lines.map((line) => (
          <li
            key={line.icon}
            className="flex items-center gap-4 py-3 text-body-large"
          >
            <Icon
              name={line.icon}
              className={
                line.icon === "sync_problem"
                  ? "text-error"
                  : "text-on-surface-variant"
              }
            />
            <span className="min-w-0 flex-1">{line.text}</span>
          </li>
        ))}
      </ul>
      {view.retry ? (
        <div className="flex justify-end">
          <Button variant="text" flush="end" loading={retrying} onClick={again}>
            {SYNC_SHEET_COPY.retry}
          </Button>
        </div>
      ) : null}
    </ObjectSheet>
  );
}
