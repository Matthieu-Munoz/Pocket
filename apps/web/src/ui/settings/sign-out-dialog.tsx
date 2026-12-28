"use client";
// _Se déconnecter_'s dialog. Fetched as what asks for it shows
// (account-section.tsx).

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useUnnotedWords } from "@/keys/use-phrase";
import { api, apiErrorMessage, holdSignInRedirect } from "@/lib/api";
import { useOptionalStoreSelect } from "@/local";
import { StakesMovedError, signOutAndWipe } from "@/local/leave";
import {
  useLocalPocketId,
  useLocalUnsent,
  useLocalUnsentKnown,
  useLocalWipe,
  useToday,
} from "@/local/react";
import { askSignOut } from "@/local/wipe";
import { noteWipeFailed } from "@/local/wipe-note";
import { downloadPlainExport } from "@/sync-mode/export-plain";
import { useSyncMode } from "@/sync-mode/gate";
import { SYNC_MODE_COPY } from "@/sync-mode/logic";
import { forgetPlaces } from "@/ui/pocket/return-place";
import { useOnline } from "@/ui/pocket/use-online";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { Reveal } from "@/ui/system/reveal";
import { useSnackbar } from "@/ui/system/snackbar";
import { TextField } from "@/ui/system/text-field";
import { ACCOUNT_COPY as A } from "./account-copy";
import {
  ACCOUNT_DIALOGS as C,
  signOutUnsentLine,
} from "./account-dialogs-copy";
import { toSignIn } from "./account-section";
import { forgetLastRows } from "./last-rows-item";
import { asksToType, useStakes } from "./stakes";
import { AsideGoes, useAside, WordsNotNoted } from "./words-not-noted";

/**
 * _Se déconnecter ?_ (sync on: the web always syncs). With `everywhere`,
 * every session of the account ends (`POST auth/logout-all`); otherwise this
 * one (`POST auth/logout`). Either way this browser lands on /connexion.
 * Changes not sent yet are sent first when online (design §8.5: "pushed
 * first or listed"): on opening, the leader tab is asked to send them and
 * _Se déconnecter_ waits meanwhile. What is left adds its warning and
 * _Écris SUPPRIMER pour confirmer_ (plan, wave LB: decided at the merge):
 * they go only once it is typed, and only as the dialog counts them
 * (`useStakes`). `unsent` is the count before the first one comes back (static renders).
 */
/**
 * The sign-out dialog's count of unsent changes: the store's live count
 * (`live`, null when this tab has no store) or the one read from this
 * browser's store since (`counted`), whichever says more.
 */
export function signOutUnsent(live: number | null, counted: number): number {
  return Math.max(live ?? 0, counted);
}

export function SignOutDialog({
  open,
  everywhere,
  unsent: initialUnsent = 0,
  onClose,
  onShowWords,
}: {
  open: boolean;
  everywhere: boolean;
  unsent?: number;
  onClose: () => void;
  /** Where /phrase can be reached: opens it. */
  onShowWords?: () => void;
}) {
  const snackbar = useSnackbar();
  const wipe = useLocalWipe();
  const pocketId = useLocalPocketId();
  const countUnsent = useLocalUnsent();
  // Until the session's Pocket is known here, no count holds (it reads 0):
  // _Se déconnecter_ waits as while sending.
  const known = useLocalUnsentKnown();
  // A tab waiting for the leader lock has no count or sender yet. Its
  // first snapshot can still reveal changes left by the preceding tab.
  const opening = useOptionalStoreSelect((s) => s?.phase === "opening");
  const online = useOnline();
  // The leader keeps the count in every tab's sync status (a change written
  // while the dialog is open brings the question back); `counted` is a
  // count read from this browser's store: at open when this tab has no
  // store, or the refusal's at confirm.
  // One value each: a sync's progress renders no dialog (Y3).
  const live = useOptionalStoreSelect((s) => s?.sync?.unsent ?? null);
  const state = useOptionalStoreSelect((s) =>
    s?.phase === "ready" ? s.state : null,
  );
  const today = useToday();
  const fieldId = useId();
  const [busy, setBusy] = useState(false);
  // Arm the wait while closed, before the next dialog can be painted.
  // An initially open static render uses its supplied count.
  const [sending, setSending] = useState(!open);
  const [counted, setCounted] = useState(initialUnsent);
  const kept = useAside(open);
  const wordsNow = useUnnotedWords();
  const {
    shown,
    typed,
    setTyped,
    ready: agreed,
    agree,
  } = useStakes(
    {
      unsent: signOutUnsent(live, counted - (kept ?? 0)) + (kept ?? 0),
      aside: kept ?? 0,
      words: wordsNow ?? false,
    },
    open,
    pocketId,
  );
  const { words, aside = 0 } = shown;
  const unsentLine = signOutUnsentLine((shown.unsent ?? 0) - aside);
  // As the mode's gate last read the list; none outside it, or offline.
  const me = useSyncMode()?.me;
  const others = me?.devices.some((d) => !d.revokedAt && d.id !== me.deviceId);
  const asks = asksToType(shown);
  const ready = known && !opening && agreed;
  const hasLive = live !== null;
  const cancelId = useId();
  const warning = useRef<HTMLFormElement>(null);
  const hadWarning = useRef(false);
  useLayoutEffect(() => {
    // When the upload removes the focused field or export button, return
    // to the safe choice. Leave focus alone if the user moved elsewhere.
    if (
      hadWarning.current &&
      open &&
      !busy &&
      !asks &&
      // It is still there, fading: about to take the focus away with it.
      (document.activeElement === document.body ||
        warning.current?.contains(document.activeElement)) &&
      document.hasFocus()
    ) {
      const cancel = document.getElementById(cancelId);
      if (cancel?.closest("dialog:modal")) cancel.focus();
    }
    hadWarning.current = open && asks;
  }, [open, busy, asks, cancelId]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: sends and counts once per opening
  useEffect(() => {
    if (!open || !known || opening) {
      setSending(true);
      return;
    }
    let alive = true;
    setCounted(initialUnsent);
    // Online, unsent changes go first; the live count follows them out.
    const push = online && (live === null || live > 0);
    if (hasLive && !push) {
      setSending(false);
      return;
    }
    setSending(true);
    countUnsent({ push }).then(
      (n) => {
        if (!alive) return;
        if (!hasLive) setCounted(n);
        setSending(false);
      },
      () => {
        if (alive) setSending(false);
      },
    );
    return () => {
      alive = false;
    };
  }, [open, known, opening, countUnsent, hasLive, initialUnsent]);

  // A new live count replaces a refusal's older one.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset when the live count moves
  useEffect(() => {
    if (hasLive) setCounted(0);
  }, [live, hasLive]);

  const confirm = async () => {
    if (
      !ready ||
      busy ||
      sending ||
      wordsNow === undefined ||
      kept === undefined
    )
      return;
    setBusy(true);
    try {
      // Already signed out (the session ended elsewhere) counts as done.
      // Either way this browser's copy of the budget goes, as the dialog
      // says it.
      await signOutAndWipe({
        agree: async () => {
          // A turn-off still being checked keeps the copy.
          await countUnsent();
          return agree();
        },
        logout: (through) => {
          const out = () =>
            everywhere ? api.authLogoutAll() : api.authLogout();
          return pocketId ? askSignOut(pocketId, through, out) : out();
        },
        wipe: (through) => {
          forgetPlaces();
          return wipe({ through }).finally(forgetLastRows);
        },
        wipeFailed: () => noteWipeFailed(),
        holdRedirect: holdSignInRedirect,
      });
      toSignIn();
    } catch (error) {
      setBusy(false);
      // Not what the dialog said any more: it says it, and asks again.
      if (error instanceof StakesMovedError) return;
      onClose();
      snackbar.show(apiErrorMessage(error));
    }
  };

  return (
    <Dialog
      open={open}
      alert
      dismissible={!busy}
      onClose={() => {
        if (!busy) onClose();
      }}
      title={C.signOutTitle}
      actions={
        <>
          <Button
            variant="text"
            id={cancelId}
            autoFocus
            onClick={onClose}
            disabled={busy}
          >
            {C.cancel}
          </Button>
          <Button
            variant="text"
            destructive={asks}
            type="submit"
            form={fieldId}
            disabled={!ready}
            loading={
              busy ||
              (open &&
                (sending ||
                  !known ||
                  opening ||
                  wordsNow === undefined ||
                  kept === undefined))
            }
          >
            {A.signOut}
          </Button>
        </>
      }
    >
      <p>{others ? C.signOutBody : C.signOutBodyAlone}</p>
      <form
        ref={warning}
        id={fieldId}
        onSubmit={(event) => {
          event.preventDefault();
          void confirm();
        }}
      >
        {/* Each opening starts at rest. */}
        <Reveal key={String(open)} show={asks}>
          {words ? <WordsNotNoted why={words} onShow={onShowWords} /> : null}
          {unsentLine ? <p className="mt-2">{unsentLine}</p> : null}
          <AsideGoes n={aside} />
          {state && unsentLine ? (
            // The plain export first (local-only, LO2): what this browser
            // holds, its unsent changes included.
            <div className="mt-3">
              <Button
                variant="secondary"
                icon="download"
                disabled={busy}
                onClick={() => {
                  try {
                    downloadPlainExport(state, today);
                    snackbar.show(SYNC_MODE_COPY.exportReady);
                  } catch {
                    snackbar.show(SYNC_MODE_COPY.exportFailed);
                  }
                }}
              >
                {SYNC_MODE_COPY.exportData}
              </Button>
            </div>
          ) : null}
          <TextField
            className="mt-4"
            label={C.deleteField}
            name="confirm"
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            value={typed}
            readOnly={busy}
            onChange={(event) => setTyped(event.target.value)}
          />
        </Reveal>
      </form>
    </Dialog>
  );
}
