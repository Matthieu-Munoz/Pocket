"use client";

import { ApiError, type User } from "@pocket/shared";
import { useEffect, useId, useState } from "react";
import { signInHref } from "@/app/connexion/next-path";
import { api, apiErrorMessage, holdSignInRedirect } from "@/lib/api";
import { askAccountDeletion } from "@/local/leave";
import { useLocalWipe } from "@/local/react";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { FormError } from "@/ui/system/form-feedback";
import { Reveal } from "@/ui/system/reveal";
import { useSnackbar } from "@/ui/system/snackbar";
import { TextField } from "@/ui/system/text-field";
import { ACCOUNT_COPY as C, deleteConfirmed } from "./account-copy";
import { SignOutDialog, toSignIn } from "./account-section";
import { Bone } from "./bone";
import { forgetLastRows } from "./last-rows-item";
import { ListRow } from "./list-row";

type Action = "signOut" | "signOutEverywhere" | "delete";

/**
 * The body of Réglages' _Compte Google_ (settings.md § Compte Google), the
 * last section: the signed-in account (from `GET auth/session`), then _Se déconnecter_,
 * _Se déconnecter partout_ and _Supprimer mon compte_ with their dialogs.
 * The sign-out dialog counts the changes this browser's store hasn't sent
 * when it opens, and again before the session ends.
 */
export function AccountSection() {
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
    <div className="flex flex-col">
      <div
        className="flex min-h-14 items-center gap-4 px-4 py-3"
        aria-busy={user === null || undefined}
      >
        <Reveal
          show
          fade
          swap={user ? "account" : "wait"}
          className="flex min-w-0 items-center gap-4"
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
              className="flex min-w-0 items-center gap-4"
            >
              <div className="size-10 shrink-0 rounded-full bg-surface-container-high" />
              <div className="flex min-w-0 flex-col">
                <p className="text-body-large">
                  <Bone>{"0".repeat(8)}</Bone>
                </p>
                {/* As long as most addresses: two lines where they take two. */}
                <p className="break-all text-body-medium">
                  <Bone>{"0".repeat(16)}</Bone>
                </p>
              </div>
            </div>
          )}
        </Reveal>
      </div>
      <div className="flex flex-col">
        <ListRow
          icon="logout"
          writes
          aria-haspopup="dialog"
          onClick={() => onAction("signOut")}
        >
          {C.signOut}
        </ListRow>
        <ListRow
          icon="devices"
          writes
          aria-haspopup="dialog"
          onClick={() => onAction("signOutEverywhere")}
        >
          {C.signOutEverywhere}
        </ListRow>
        <ListRow
          icon="person_remove"
          writes
          aria-haspopup="dialog"
          onClick={() => onAction("delete")}
        >
          {C.deleteAccount}
        </ListRow>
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
  onKeep,
  onDelete,
}: {
  open: boolean;
  onKeep: () => void;
  onDelete: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const remove = async () => {
    if (busy) return;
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
            loading={busy}
            onClick={() => void remove()}
          >
            {C.deleteLocalConfirm}
          </Button>
        </>
      }
    >
      <FormError message={failed ? C.deleteLocalFailed : null} />
    </Dialog>
  );
}
