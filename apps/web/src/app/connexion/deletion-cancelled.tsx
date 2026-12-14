"use client";

import { useEffect } from "react";
import { useSnackbar } from "@/ui/system/snackbar";
import { SIGN_IN_COPY } from "./sign-in-copy";
import { takeDeletionCancelled } from "./sign-in-flow";

/**
 * _Ta demande de suppression est annulée._ on the first screen after a
 * sign-in that cancelled the account's deletion (sign-in.md § States). The
 * sign-in page leaves the note in session storage; the app reads it once.
 */
export function DeletionCancelledSnackbar() {
  const snackbar = useSnackbar();
  useEffect(() => {
    if (takeDeletionCancelled(window.sessionStorage)) {
      snackbar.show(SIGN_IN_COPY.deletionCancelled);
    }
  }, [snackbar]);
  return null;
}
