"use client";
// _Se déconnecter_, asked for in Réglages and on the pages of a browser
// without its key: those are in every page's code, so its dialog and the rest
// of _Compte Google_ have their own modules (sign-out-dialog.tsx,
// account-actions.tsx, delete-account-dialog.tsx).

import { type ComponentProps, useEffect, useState } from "react";
import { SIGN_IN_PATH } from "@/app/connexion/next-path";
import { apiErrorMessage } from "@/lib/api";
import { forgetPlaces } from "@/ui/pocket/return-place";
import { useLoaded } from "@/ui/subscriptions/use-loaded";
import { RELOAD, serverAnswers, UPDATED } from "@/ui/system/late-screen";
import { useSnackbar } from "@/ui/system/snackbar";

/** Leaves the app for the sign-in page (a full load: nothing of the session stays in memory). */
export function toSignIn() {
  forgetPlaces();
  window.location.assign(SIGN_IN_PATH);
}

const load = () => import("./sign-out-dialog");

/** A dialog's module, fetched as its button shows (no page of the app waits for it), and whether it is open. */
export function useLateDialog<T>(
  load: () => Promise<T>,
  { open, onClose }: { open: boolean; onClose: () => void },
): { is: T; open: boolean } | null {
  const snackbar = useSnackbar();
  // Asked for again by the next press.
  const loaded = useLoaded(load, open, (error) => {
    if (!open) return;
    onClose();
    // Its file went with an earlier version: only the page anew has it.
    void serverAnswers().then((gone) =>
      gone
        ? snackbar.show(UPDATED, {
            label: RELOAD,
            onAction: () => window.location.reload(),
          })
        : snackbar.show(apiErrorMessage(error)),
    );
  });
  // It opens from closed, so it counts what is unsent before it can be used.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(loaded !== null), [loaded]);
  return loaded && { is: loaded, open: open && ready };
}

export function SignOutDialog(
  props: ComponentProps<Awaited<ReturnType<typeof load>>["SignOutDialog"]>,
) {
  const late = useLateDialog(load, props);
  return late ? <late.is.SignOutDialog {...props} open={late.open} /> : null;
}
