"use client";
// The switch of _Synchroniser mes appareils_ on the web (docs/design/screens/
// sync.md § The section in Réglages). The web is always on, so it only turns
// sync off. Its dialog is fetched once Réglages shows the switch: the keys
// gate is on every page, and this module with it, so the dialog's steps, its
// backup and its fields would be in every page's first load.
import { useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useOnline } from "@/ui/pocket/use-online";
import { useLoaded } from "@/ui/subscriptions/use-loaded";
import { useSnackbar } from "@/ui/system/snackbar";
import { Switch } from "@/ui/system/switch";
import { SYNC_MODE_COPY as C } from "./logic";

const loadDialog = () => import("./turn-off-dialog");

/** The switch row: on, with the sync's meta under it; a tap opens the dialog. */
export function SyncSwitch({ meta }: { meta: string }) {
  const online = useOnline();
  const snackbar = useSnackbar();
  // Closed, the dialog stays until it has left; a new round starts again.
  const [open, setOpen] = useState(false);
  const [round, setRound] = useState(0);
  const dialog = useLoaded(loadDialog, round, (error) => {
    if (!open) return;
    setOpen(false);
    snackbar.show(apiErrorMessage(error));
  });
  return (
    <>
      <Switch
        label={C.switchLabel}
        supportingText={online ? meta : `${meta} · ${C.online}`}
        checked
        disabled={!online}
        onChange={(on) => {
          if (on) return;
          setRound((n) => n + 1);
          setOpen(true);
        }}
      />
      {dialog && round > 0 ? (
        <dialog.TurnOffDialog
          key={round}
          open={open}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
