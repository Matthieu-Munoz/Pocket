"use client";
// _Supprimer mon compte_'s dialogs. Fetched as its row shows
// (account-actions.tsx).

import { ApiError } from "@pocket/shared";
import { useId, useState } from "react";
import { useUnnotedWords, type WordsAsk } from "@/keys/use-phrase";
import { api, apiErrorMessage, holdSignInRedirect } from "@/lib/api";
import { useOptionalStoreSelect } from "@/local";
import { askAccountDeletion } from "@/local/leave";
import { useLocalWipe } from "@/local/react";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { FormError } from "@/ui/system/form-feedback";
import { useSnackbar } from "@/ui/system/snackbar";
import { TextField } from "@/ui/system/text-field";
import {
  ACCOUNT_COPY as C,
  deleteConfirmed,
  signOutUnsentLine,
} from "./account-copy";
import { toSignIn } from "./account-section";
import { forgetLastRows } from "./last-rows-item";
import { AsideGoes, useAside, WordsNotNoted } from "./words-not-noted";

/**
 * _Supprimer ton compte ?_ with the typed _SUPPRIMER_ (settings.md
 * § Compte Google): `POST me/delete` marks the deletion (30 days, cancelled
 * by signing back in) and ends every session, so this browser lands on
 * /connexion.
 */
export function DeleteAccountDialog({
  open,
  onClose,
  onShowWords,
}: {
  open: boolean;
  onClose: () => void;
  onShowWords?: () => void;
}) {
  const snackbar = useSnackbar();
  const wipe = useLocalWipe();
  const fieldId = useId();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  // Asked: the account goes in 30 days; this browser's copy is the next question.
  const [deleted, setDeleted] = useState(false);
  const ready = deleteConfirmed(typed);
  const words = useUnnotedWords() || null;
  const aside = useAside(deleted);
  const outbox = useOptionalStoreSelect((s) => s?.sync?.unsent ?? 0);

  const cancel = () => {
    if (busy) return;
    setTyped("");
    onClose();
  };
  const confirm = async () => {
    if (!ready || busy) return;
    setBusy(true);
    try {
      // Every session ends here: a sync's 401 meanwhile must not skip the
      // next question for /connexion (the redirect stays held until then).
      await askAccountDeletion({
        remove: () => api.meDelete(),
        holdRedirect: holdSignInRedirect,
      });
      setDeleted(true);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return toSignIn();
      setBusy(false);
      snackbar.show(apiErrorMessage(error));
    }
  };

  return (
    <>
      <Dialog
        open={open && !deleted}
        alert
        dismissible={!busy}
        onClose={cancel}
        title={C.deleteTitle}
        actions={
          <>
            <Button variant="text" autoFocus onClick={cancel} disabled={busy}>
              {C.cancel}
            </Button>
            <Button
              variant="text"
              destructive
              type="submit"
              form={fieldId}
              disabled={!ready}
              loading={busy}
            >
              {C.deleteConfirm}
            </Button>
          </>
        }
      >
        <p>{C.deleteBody}</p>
        {words ? <WordsNotNoted why={words} onShow={onShowWords} /> : null}
        <form
          id={fieldId}
          className="mt-4"
          onSubmit={(event) => {
            event.preventDefault();
            void confirm();
          }}
        >
          <TextField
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
        </form>
      </Dialog>
      <DeleteLocalDataDialog
        open={deleted}
        words={words}
        unsent={outbox}
        aside={aside}
        known={aside !== undefined}
        onKeep={toSignIn}
        onDelete={async () => {
          await wipe({ confirmed: true }).finally(forgetLastRows);
          toSignIn();
        }}
      />
    </>
  );
}

/**
 * _Supprimer aussi les données de ce navigateur ?_ (09-content § Confirmation
 * dialogs), once the deletion is asked: _Garder_ (focused, the default)
 * keeps this browser's copy; _Supprimer_ wipes it. Either way the browser
 * then lands on /connexion (the deletion ended every session). When
 * something couldn't be deleted, it stays open and says so: _Supprimer_
 * tries again.
 */
export function DeleteLocalDataDialog({
  open,
  words = null,
  unsent = 0,
  aside = 0,
  known = true,
  onKeep,
  onDelete,
}: {
  open: boolean;
  /** What to say of the words first: they go with SUPPRIMER typed. */
  words?: WordsAsk | null;
  /** Changes this browser alone has: the same. */
  unsent?: number;
  aside?: number;
  /** Those were counted. */
  known?: boolean;
  onKeep: () => void;
  onDelete: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [typed, setTyped] = useState("");
  const asks = words !== null || unsent > 0 || aside > 0;
  const ready = known && (!asks || deleteConfirmed(typed));
  const line = signOutUnsentLine(unsent, false);
  const remove = async () => {
    if (busy || !ready) return;
    setBusy(true);
    try {
      await onDelete();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      alert
      dismissible={!busy}
      onClose={() => {
        if (!busy) onKeep();
      }}
      title={C.deleteLocalTitle}
      actions={
        <>
          <Button variant="text" autoFocus onClick={onKeep} disabled={busy}>
            {C.deleteLocalKeep}
          </Button>
          <Button
            variant="text"
            destructive
            disabled={!ready}
            loading={busy}
            onClick={() => void remove()}
          >
            {C.deleteLocalConfirm}
          </Button>
        </>
      }
    >
      {asks ? (
        <>
          {words ? <WordsNotNoted why={words} /> : null}
          {line ? <p className="mt-2">{line}</p> : null}
          <AsideGoes n={aside} />
          <TextField
            className="mt-4"
            label={C.deleteField}
            name="confirm-local"
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            value={typed}
            readOnly={busy}
            onChange={(event) => setTyped(event.target.value)}
          />
        </>
      ) : null}
      <FormError message={failed ? C.deleteLocalFailed : null} />
    </Dialog>
  );
}
