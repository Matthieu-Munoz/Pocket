"use client";

import { settingsResponseOf } from "@pocket/shared";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useLoadedState, useStoreWriter } from "@/ui/plan/local-data";
import { IconButton } from "@/ui/system/icon-button";
import { useSnackbar } from "@/ui/system/snackbar";
import { finishLaterPatch } from "./setup-steps";

/**
 * _Terminer plus tard_: opens Home. Before step 1 is done it first marks
 * setup as left for later (`finishLaterPatch`), so the app no longer sends
 * the account back to setup and Home offers _Reprendre les premiers pas_.
 * Nothing to finish when setup is done (the restart opens its last step).
 */
export function FinishLaterButton() {
  const router = useRouter();
  const snackbar = useSnackbar();
  const [busy, setBusy] = useState(false);
  const { run, state } = useStoreWriter();
  const loaded = useLoadedState();
  const done =
    loaded !== null && settingsResponseOf(loaded).settings.setupDoneAt !== null;

  const leave = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { settings } = settingsResponseOf(state());
      const patch = finishLaterPatch({
        step: settings.setupStep,
        doneAt: settings.setupDoneAt,
      });
      if (patch) await run({ type: "setup.patch", body: patch });
      router.push("/");
    } catch (error) {
      snackbar.show(apiErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  if (done) return null;
  return (
    <IconButton
      icon="close"
      label="Terminer plus tard"
      aria-busy={busy || undefined}
      className="size-12!"
      onClick={() => void leave()}
    />
  );
}
