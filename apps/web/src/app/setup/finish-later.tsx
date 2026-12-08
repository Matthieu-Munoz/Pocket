"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, apiErrorMessage } from "@/lib/api";
import { Button } from "@/ui/system/button";
import { useSnackbar } from "@/ui/system/snackbar";
import { finishLaterPatch } from "./setup-steps";

/**
 * _Terminer plus tard_: opens Plan. Before step 1 is done it first marks
 * setup as left for later (`finishLaterPatch`), so the app no longer sends
 * the account back to setup and Plan offers _Reprendre les premiers pas_.
 */
export function FinishLaterButton() {
  const router = useRouter();
  const snackbar = useSnackbar();
  const [busy, setBusy] = useState(false);

  const leave = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const patch = finishLaterPatch(await api.setupGet());
      if (patch) await api.setupPatch({ body: patch });
      router.push("/plan");
    } catch (error) {
      snackbar.show(apiErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button variant="text" writes loading={busy} onClick={() => void leave()}>
      Terminer plus tard
    </Button>
  );
}
