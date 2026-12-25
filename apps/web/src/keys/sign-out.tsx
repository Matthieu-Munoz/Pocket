"use client";
// _Se déconnecter_ on the pages of a browser without its key (pairing.md
// § Web: unlocking a browser): Réglages' own dialog (`SignOutDialog`), so
// the unsent changes are sent first or listed, they go only with SUPPRIMER
// typed, and this browser's copy and key go with the session (design §8.5).
import { KEYS_COPY as C } from "@pocket/shared";
import { useEffect, useState } from "react";
import { api, apiErrorMessage, holdSignInRedirect } from "@/lib/api";
import { isPocketAnswer } from "@/lib/pocket-answer";
import { LocalStoreIdentity } from "@/local/react";
import { SignOutDialog } from "@/ui/settings/account-section";
import { Button } from "@/ui/system/button";
import { useSnackbar } from "@/ui/system/snackbar";
import { type ThisBrowser, thisBrowser } from "./this-browser";

/** Behind the gate: the session's Pocket is known. */
export function SignOutButton({ flush }: { flush?: "start" }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Button
        variant="text"
        icon="logout"
        flush={flush}
        aria-haspopup="dialog"
        onClick={() => setAsking(true)}
      >
        {C.signOut}
      </Button>
      <SignOutDialog
        open={asking}
        everywhere={false}
        onClose={() => setAsking(false)}
      />
    </>
  );
}

/**
 * On the removed browser's page, outside the gate: the store of the Pocket
 * this browser holds is opened while the dialog asks (its unsent changes
 * counted and exported), and closed again on _Annuler_. Its session is over,
 * so the 401 its sync gets must not leave for /connexion meanwhile.
 */
export function RevokedSignOut() {
  const snackbar = useSnackbar();
  const [here, setHere] = useState<ThisBrowser | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (asking) return holdSignInRedirect();
  }, [asking]);

  const start = async () => {
    setBusy(true);
    const found = await thisBrowser();
    if (found) {
      setHere(found);
      setAsking(true);
      setBusy(false);
      return;
    }
    // Nothing kept here to count or delete: the session alone, already over
    // (401) most of the time.
    try {
      await api.authLogout();
    } catch (error) {
      if (!(isPocketAnswer(error) && error.status === 401)) {
        setBusy(false);
        snackbar.show(apiErrorMessage(error));
        return;
      }
    }
    window.location.assign("/connexion");
  };

  return (
    <>
      {here ? (
        <LocalStoreIdentity
          pocketId={here.pocketId}
          deviceId={asking ? here.deviceId : null}
        />
      ) : null}
      <Button
        variant="text"
        icon="logout"
        aria-haspopup="dialog"
        loading={busy}
        onClick={() => void start()}
      >
        {C.signOut}
      </Button>
      <SignOutDialog
        open={asking}
        everywhere={false}
        onClose={() => setAsking(false)}
      />
    </>
  );
}
