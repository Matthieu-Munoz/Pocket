"use client";

import { ApiError, type User } from "@pocket/shared";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { SIGN_IN_PATH, signInHref } from "@/app/connexion/next-path";
import { api, apiErrorMessage, holdSignInRedirect } from "@/lib/api";
import { useOptionalStoreSelect } from "@/local";
import {
  askAccountDeletion,
  signOutAndWipe,
  UnsentChangesError,
} from "@/local/leave";
import {
  useLocalPocketId,
  useLocalUnsent,
  useLocalUnsentKnown,
  useLocalWipe,
  useToday,
} from "@/local/react";
import { outboxRevision } from "@/local/wipe";
import { downloadPlainExport } from "@/sync-mode/export-plain";
import { SYNC_MODE_COPY } from "@/sync-mode/logic";
import { useOnline } from "@/ui/pocket/use-online";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { useSnackbar } from "@/ui/system/snackbar";
import { TextField } from "@/ui/system/text-field";
import {
  ACCOUNT_COPY as C,
  deleteConfirmed,
  signOutUnsentLine,
} from "./account-copy";
import { ListRow } from "./list-row";

type Action = "signOut" | "signOutEverywhere" | "delete";

/** Leaves the app for the sign-in page (a full load: nothing of the session stays in memory). */
function toSignIn() {
  window.location.assign(SIGN_IN_PATH);
}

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
 * _Se déconnecter ?_ (sync on: the web always syncs). With `everywhere`,
 * every session of the account ends (`POST auth/logout-all`); otherwise this
 * one (`POST auth/logout`). Either way this browser lands on /connexion.
 * Changes not sent yet are sent first when online (design §8.5: "pushed
 * first or listed"): on opening, the leader tab is asked to send them and
 * _Se déconnecter_ waits meanwhile; again on _Se déconnecter_. What is
 * left adds its warning and _Écris SUPPRIMER pour confirmer_ (plan, wave
 * LB: decided at the merge): they go only once it is typed. `unsent` is
 * the count before the first one comes back (static renders).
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
}: {
  open: boolean;
  everywhere: boolean;
  unsent?: number;
  onClose: () => void;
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
  const [typed, setTyped] = useState("");
  const unsent = signOutUnsent(live, counted);
  const unsentLine = signOutUnsentLine(unsent);
  const ready = known && !opening && (unsent === 0 || deleteConfirmed(typed));
  const hasLive = live !== null;
  const cancelId = useId();
  const hadWarning = useRef(false);
  useLayoutEffect(() => {
    // When the upload removes the focused field or export button, return
    // to the safe choice. Leave focus alone if the user moved elsewhere.
    if (
      hadWarning.current &&
      open &&
      !busy &&
      !unsentLine &&
      document.activeElement === document.body &&
      document.hasFocus()
    ) {
      const cancel = document.getElementById(cancelId);
      if (cancel?.closest("dialog:modal")) cancel.focus();
    }
    hadWarning.current = open && !!unsentLine;
  }, [open, busy, unsentLine, cancelId]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: sends and counts once per opening
  useEffect(() => {
    if (!open || !known || opening) {
      setSending(true);
      return;
    }
    let alive = true;
    setTyped("");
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
    if (!ready || busy || sending) return;
    setBusy(true);
    try {
      // Already signed out (the session ended elsewhere) counts as done.
      // Either way this browser's copy of the budget goes, unsent changes
      // only once SUPPRIMER is typed.
      const lossConfirmed = unsent > 0 && deleteConfirmed(typed);
      const through =
        lossConfirmed && pocketId ? await outboxRevision(pocketId) : 0;
      await signOutAndWipe({
        unsent: () => countUnsent({ push: online }),
        logout: () => (everywhere ? api.authLogoutAll() : api.authLogout()),
        wipe: () => wipe({ through }),
        lossConfirmed,
        holdRedirect: holdSignInRedirect,
      });
      toSignIn();
    } catch (error) {
      setBusy(false);
      if (error instanceof UnsentChangesError) {
        // Written since the dialog opened: say so, and ask for SUPPRIMER.
        setCounted(error.unsent);
        return;
      }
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
            destructive={unsentLine !== null}
            type="submit"
            form={fieldId}
            disabled={!ready}
            loading={busy || (open && (sending || !known || opening))}
          >
            {C.signOut}
          </Button>
        </>
      }
    >
      <p>{C.signOutBody}</p>
      {unsentLine ? <p className="mt-2">{unsentLine}</p> : null}
      {unsentLine && state ? (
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
      <form
        id={fieldId}
        className={unsentLine ? "mt-4" : undefined}
        onSubmit={(event) => {
          event.preventDefault();
          void confirm();
        }}
      >
        {unsentLine ? (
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
        ) : null}
      </form>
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
  );
}

/**
 * _Supprimer aussi les données de ce navigateur ?_ (09-content § Confirmation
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
  const [busy, setBusy] = useState(false);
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
            onClick={() => {
              if (busy) return;
              setBusy(true);
              onDelete();
            }}
          >
            {C.deleteLocalConfirm}
          </Button>
        </>
      }
    />
  );
}
