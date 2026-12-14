"use client";

import { settingsResponseOf } from "@pocket/shared";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useStoreWriter } from "@/ui/plan/local-data";
import { Button } from "@/ui/system/button";
import { useSnackbar } from "@/ui/system/snackbar";
import { finishLaterPatch } from "./setup-steps";

/**
 * _Terminer plus tard_: opens Home. Before step 1 is done it first marks
 * setup as left for later (`finishLaterPatch`), so the app no longer sends
 * the account back to setup and Home offers _Reprendre les premiers pas_.
 */
export function FinishLaterButton() {
  const router = useRouter();
  const snackbar = useSnackbar();
  const [busy, setBusy] = useState(false);
  const { run, state } = useStoreWriter();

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

  return (
    <Button variant="text" loading={busy} onClick={() => void leave()}>
      Terminer plus tard
    </Button>
  );
}
