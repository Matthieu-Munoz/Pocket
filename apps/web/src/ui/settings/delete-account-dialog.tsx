"use client";
// _Supprimer mon compte_'s dialogs. Fetched as its row shows
// (account-actions.tsx).

import { ApiError, type Id } from "@pocket/shared";
import { useId, useState } from "react";
import { useUnnotedWords, type WordsAsk } from "@/keys/use-phrase";
import { api, apiErrorMessage, holdSignInRedirect } from "@/lib/api";
import { useOptionalStoreSelect } from "@/local";
import { askAccountDeletion, StakesMovedError } from "@/local/leave";
import { useLocalPocketId, useLocalWipe } from "@/local/react";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { FormError } from "@/ui/system/form-feedback";
import { useSnackbar } from "@/ui/system/snackbar";
import { TextField } from "@/ui/system/text-field";
import {
  ACCOUNT_DIALOGS as C,
  deleteConfirmed,
  signOutUnsentLine,
} from "./account-dialogs-copy";
import { toSignIn } from "./account-section";
import { forgetLastRows } from "./last-rows-item";
import { asksToType, useStakes } from "./stakes";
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
  const pocketId = useLocalPocketId();
  const [busy, setBusy] = useState(false);
  // Asked: the account goes in 30 days; this browser's copy is the next question.
  const [deleted, setDeleted] = useState(false);
  const words = useUnnotedWords() || false;
  // This browser's changes are the next question's.
  const { shown, typed, setTyped, agree } = useStakes(
    { words },
    open && !deleted,
    pocketId,
  );
  const ready = deleteConfirmed(typed);
  const aside = useAside(deleted);
  const outbox = useOptionalStoreSelect((s) => s?.sync?.unsent ?? 0);

  const cancel = () => {
    if (busy) return;
    onClose();
  };
  const confirm = async () => {
    if (!ready || busy) return;
    setBusy(true);
    try {
      // Every session ends here: a sync's 401 meanwhile must not skip the
      // next question for /connexion (the redirect stays held until then).
      await askAccountDeletion({
        remove: async () => {
          await agree();
          return api.meDelete();
        },
        holdRedirect: holdSignInRedirect,
      });
      setDeleted(true);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return toSignIn();
      setBusy(false);
      // It says what changed, and asks again.
      if (error instanceof StakesMovedError) return;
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
        {shown.words ? (
          <WordsNotNoted why={shown.words} onShow={onShowWords} />
        ) : null}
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
        pocketId={pocketId}
        onDelete={async (through) => {
          await wipe({ through, confirmed: true }).finally(forgetLastRows);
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
  words: wordsNow = false,
  unsent: unsentNow = 0,
  aside: asideNow = 0,
  pocketId = null,
  known = true,
  onKeep,
  onDelete,
}: {
  open: boolean;
  /** What to say of the words first: they go with SUPPRIMER typed. */
  words?: WordsAsk | false;
  /** Changes this browser alone has: the same. */
  unsent?: number;
  aside?: number;
  pocketId?: Id | null;
  /** Those were counted. */
  known?: boolean;
  onKeep: () => void;
  /** `through`: the last edit the confirmation covers. */
  onDelete: (through: number) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const {
    shown,
    typed,
    setTyped,
    ready: agreed,
    agree,
  } = useStakes(
    { unsent: unsentNow + asideNow, aside: asideNow, words: wordsNow },
    open,
    pocketId,
  );
  const { words, aside = 0 } = shown;
  const unsent = (shown.unsent ?? 0) - aside;
  const asks = asksToType(shown);
  const ready = known && agreed;
  const line = signOutUnsentLine(unsent, false);
  const remove = async () => {
    if (busy || !ready) return;
    setBusy(true);
    try {
      await onDelete(await agree());
    } catch (error) {
      setFailed(!(error instanceof StakesMovedError));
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
