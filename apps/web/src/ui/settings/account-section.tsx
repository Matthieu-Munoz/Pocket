"use client";

import { ApiError, type User } from "@pocket/shared";
import { useEffect, useId, useState } from "react";
import { SIGN_IN_PATH, signInHref } from "@/app/connexion/next-path";
import { api, apiErrorMessage } from "@/lib/api";
import { signOutAndWipe } from "@/local/leave";
import { useLocalWipe } from "@/local/react";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { useSnackbar } from "@/ui/system/snackbar";
import { TextField } from "@/ui/system/text-field";
import {
  ACCOUNT_COPY as C,
  deleteConfirmed,
  signOutUnsentLine,
} from "./account-copy";

type Action = "signOut" | "signOutEverywhere" | "delete";

/** Leaves the app for the sign-in page (a full load: nothing of the session stays in memory). */
function toSignIn() {
  window.location.assign(SIGN_IN_PATH);
}

/**
 * The body of Réglages' _Compte Google_ (settings.md § Compte Google), the
 * last section: the signed-in account (from `GET auth/session`), then _Se déconnecter_,
 * _Se déconnecter partout_ and _Supprimer mon compte_ with their dialogs.
 * `unsent`: changes the local store hasn't sent yet (the sign-out dialog's
 * warning); the web store passes it once it exists.
 */
export function AccountSection({ unsent = 0 }: { unsent?: number }) {
  const [user, setUser] = useState<User | null>(null);
  const [open, setOpen] = useState<Action | null>(null);

  useEffect(() => {
    let live = true;
    api.authSession().then(
      (session) => {
        if (live) setUser(session.user);
      },
      (error: unknown) => {
        // The session ended since the page opened: sign in again, then back.
        if (live && error instanceof ApiError && error.status === 401) {
          window.location.assign(signInHref("/settings", { expired: true }));
        }
      },
    );
    return () => {
      live = false;
    };
  }, []);

  const close = () => setOpen(null);
  return (
    <>
      <AccountView user={user} onAction={setOpen} />
      <SignOutDialog
        open={open === "signOut" || open === "signOutEverywhere"}
        everywhere={open === "signOutEverywhere"}
        unsent={unsent}
        onClose={close}
      />
      <DeleteAccountDialog open={open === "delete"} onClose={close} />
    </>
  );
}

/** The account's picture, name and address, then its three actions. */
export function AccountView({
  user,
  onAction,
}: {
  /** Null while `GET auth/session` answers. */
  user: User | null;
  onAction: (action: Action) => void;
}) {
  return (
    <div className="flex flex-col gap-4 py-2">
      <div
        className="flex min-h-12 items-center gap-4"
        aria-busy={user === null || undefined}
      >
        {user ? (
          <>
            <Avatar user={user} />
            <div className="flex min-w-0 flex-col">
              <p className="text-body-large text-on-surface">{user.name}</p>
              <p className="break-all text-body-medium text-on-surface-variant">
                {user.email}
              </p>
            </div>
          </>
        ) : (
          <div
            aria-hidden
            data-skeleton=""
            className="h-10 w-56 rounded-small bg-surface-container-high"
          />
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          icon="logout"
          writes
          aria-haspopup="dialog"
          onClick={() => onAction("signOut")}
        >
          {C.signOut}
        </Button>
        <Button
          variant="secondary"
          icon="devices"
          writes
          aria-haspopup="dialog"
          onClick={() => onAction("signOutEverywhere")}
        >
          {C.signOutEverywhere}
        </Button>
        <Button
          variant="secondary"
          icon="person_remove"
          writes
          aria-haspopup="dialog"
          onClick={() => onAction("delete")}
        >
          {C.deleteAccount}
        </Button>
      </div>
    </div>
  );
}

/** Google's picture, or the name's initial on a neutral disc. */
function Avatar({ user }: { user: User }) {
  if (user.pictureUrl) {
    return (
      // biome-ignore lint/performance/noImgElement: Google's own picture URL; next/image would proxy it through the server.
      <img
        src={user.pictureUrl}
        alt=""
        width={40}
        height={40}
        referrerPolicy="no-referrer"
        className="size-10 shrink-0 rounded-full bg-surface-container-high"
      />
    );
  }
  return (
    <span
      aria-hidden
      className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary-container text-title-medium text-on-secondary-container"
    >
      {user.name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

/**
 * _Se déconnecter ?_ (sync on: the web always syncs). With `everywhere`,
 * every session of the account ends (`POST auth/logout-all`); otherwise this
 * one (`POST auth/logout`). Either way this browser lands on /connexion.
 */
export function SignOutDialog({
  open,
  everywhere,
  unsent,
  onClose,
}: {
  open: boolean;
  everywhere: boolean;
  unsent: number;
  onClose: () => void;
}) {
  const snackbar = useSnackbar();
  const wipe = useLocalWipe();
  const [busy, setBusy] = useState(false);
  const unsentLine = signOutUnsentLine(unsent);

  const confirm = async () => {
    setBusy(true);
    try {
      // Already signed out (the session ended elsewhere) counts as done.
      // Either way this browser's copy of the budget goes.
      await signOutAndWipe({
        logout: () => (everywhere ? api.authLogoutAll() : api.authLogout()),
        wipe,
      });
      toSignIn();
    } catch (error) {
      setBusy(false);
      onClose();
      snackbar.show(apiErrorMessage(error));
    }
  };

  return (
    <Dialog
      open={open}
      alert
      onClose={() => {
        if (!busy) onClose();
      }}
      title={C.signOutTitle}
      actions={
        <>
          <Button variant="text" autoFocus onClick={onClose} disabled={busy}>
            {C.cancel}
          </Button>
          <Button
            variant="text"
            destructive={unsentLine !== null}
            loading={busy}
            onClick={() => void confirm()}
          >
            {C.signOut}
          </Button>
        </>
      }
    >
      <p>{C.signOutBody}</p>
      {unsentLine ? <p className="mt-2">{unsentLine}</p> : null}
    </Dialog>
  );
}

/**
 * _Supprimer ton compte ?_ with the typed _SUPPRIMER_ (settings.md
 * § Compte Google): `POST me/delete` marks the deletion (30 days, cancelled
 * by signing back in) and ends every session, so this browser lands on
 * /connexion.
 */
export function DeleteAccountDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const snackbar = useSnackbar();
  const wipe = useLocalWipe();
  const fieldId = useId();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  // Asked: the account goes in 30 days; this browser's copy is the next question.
  const [deleted, setDeleted] = useState(false);
  const ready = deleteConfirmed(typed);

  const cancel = () => {
    if (busy) return;
    setTyped("");
    onClose();
  };
  const confirm = async () => {
    if (!ready || busy) return;
    setBusy(true);
    try {
      await api.meDelete();
      setDeleted(true);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return toSignIn();
      setBusy(false);
      snackbar.show(apiErrorMessage(error));
    }
  };

  if (deleted) {
    return (
      <DeleteLocalDataDialog
        open
        onKeep={toSignIn}
        onDelete={() => {
          void wipe()
            .catch(() => undefined)
            .then(toSignIn);
        }}
      />
    );
  }

  return (
    <Dialog
      open={open}
      alert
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
  );
}

/**
 * _Supprimer aussi les données de ce téléphone ?_ (09-content § Confirmation
 * dialogs), once the deletion is asked: _Garder_ (focused, the default)
 * keeps this browser's copy; _Supprimer_ wipes it. Either way the browser
 * then lands on /connexion (the deletion ended every session).
 */
export function DeleteLocalDataDialog({
  open,
  onKeep,
  onDelete,
}: {
  open: boolean;
  onKeep: () => void;
  onDelete: () => void;
}) {
  return (
    <Dialog
      open={open}
      alert
      onClose={onKeep}
      title={C.deleteLocalTitle}
      actions={
        <>
          <Button variant="text" autoFocus onClick={onKeep}>
            {C.deleteLocalKeep}
          </Button>
          <Button variant="text" destructive onClick={onDelete}>
            {C.deleteLocalConfirm}
          </Button>
        </>
      }
    />
  );
}
