// The sign-in screen's note, Home's session banner and the account section's
// dialogs as plain values (screens/sign-in.md § States, settings.md § Compte
// Google, home.md § Banners).
import { ApiError, ERROR_MESSAGES, rateLimitedMessage } from "@pocket/shared";
import type { SessionState, SignInResult, SignOutPlan } from "@/data/auth";
import { CleanupAfterWipeError } from "@/data/local-store/cleanup-error";
import { NeedWordsError } from "@/safety/backup-save";
import { SAFETY_COPY } from "@/safety/copy";
import {
  asideLost,
  ACCOUNT_COPY as C,
  signOutBodyKept,
  unsentGoes,
  unsentParagraph,
  wordsWaitLines,
} from "./copy";

/** The one note above the Google button, or none. */
export function signInNote(
  result: SignInResult | null,
  state: SessionState,
): string | null {
  if (result === null) return state.status === "expired" ? C.expired : null;
  if (result.ok) return null;
  switch (result.reason) {
    case "cancelled":
      return C.cancelled;
    case "google":
      return C.googleDown;
    case "noAccount":
      return C.noGoogleAccount;
    case "otherAccount":
      return C.otherAccount;
    case "server": {
      const { error } = result;
      if (error.code === "not_allowed") return ERROR_MESSAGES.not_allowed;
      if (error.code === "account_closed") return ERROR_MESSAGES.account_closed;
      if (error.code === "full") return ERROR_MESSAGES.full;
      if (error.code === "rate_limited" && error.retryAfterSeconds)
        return rateLimitedMessage(error.retryAfterSeconds);
      return error.message;
    }
  }
}

export type SessionBanner = {
  icon: "login";
  headline: string;
  action: string;
};

/** _Reconnecte-toi pour synchroniser_: the session expired with sync on. */
export function sessionBannerFor(
  state: SessionState,
  { syncOn }: { syncOn: boolean },
): SessionBanner | null {
  if (state.status !== "expired" || !syncOn) return null;
  return {
    icon: "login",
    headline: C.bannerHeadline,
    action: C.bannerAction,
  };
}

export type SignOutDialog = {
  title: string;
  body: string[];
  confirm: string;
  /** Error-colored text: unsent changes, or the only copy. */
  confirmIsError: boolean;
  /** The field _Écris SUPPRIMER pour confirmer_ gates the button. */
  typed: boolean;
  /** _Enregistrer une sauvegarde_, when the backup can be saved here. */
  backup: string | null;
  /** _Exporter mes données_ (the plain export), for unsent changes. */
  exportData: string | null;
  /** _Voir mes mots_: words nobody noted, shown before they go (Réglages only). */
  showWords: string | null;
};

export function signOutDialog(plan: SignOutPlan): SignOutDialog {
  if (plan.kind === "dataHome")
    return {
      title: C.dataHomeTitle,
      body: [
        plan.canBackUp ? C.dataHomeBody : C.dataHomeLocked,
        // Not in the backup.
        ...(plan.aside ? [unsentGoes(plan.aside)] : []),
      ],
      confirm: C.signOut,
      confirmIsError: true,
      typed: true,
      backup: plan.canBackUp ? C.saveBackup : null,
      exportData: null,
      showWords: null,
    };
  // Unsent changes exist nowhere else: listed, the plain export offered, and
  // removed only with SUPPRIMER typed (Review Focus 4; `signOut` refuses
  // without it).
  const unsent = plan.unsent > 0;
  const aside = plan.aside ?? 0;
  const kept = plan.keptOn
    ? signOutBodyKept(plan.keptOn)
    : plan.others
      ? C.signOutBody
      : C.signOutBodyAlone;
  const words = plan.words === true;
  const typed = unsent || words || aside > 0 || plan.waits !== undefined;
  return {
    title: C.signOutTitle,
    body: [
      kept,
      ...(unsent ? [unsentParagraph(plan.unsent)] : []),
      ...(aside > 0 ? [asideLost(aside)] : []),
      ...(words ? [C.wordsUnnoted] : []),
      ...wordsWaitLines(plan.waits),
    ],
    confirm: C.signOut,
    confirmIsError: typed,
    typed,
    backup: null,
    exportData: unsent && plan.canExport ? C.exportData : null,
    showWords: words ? C.showWords : null,
  };
}

/** After the account's deletion, the data here asked to go with what exists nowhere else. */
export function forgetDialog(plan: SignOutPlan): SignOutDialog {
  const dialog = signOutDialog(plan);
  return {
    ...dialog,
    title: C.keepDataTitle,
    body:
      plan.kind === "dataHome"
        ? dialog.body
        : [
            ...(plan.unsent > 0 ? [unsentGoes(plan.unsent)] : []),
            ...(plan.aside ? [asideLost(plan.aside)] : []),
            ...(plan.words ? [C.wordsUnnoted] : []),
            ...wordsWaitLines(plan.waits),
          ],
    confirm: C.remove,
  };
}

/** Behind the app lock: the same confirmation, with nothing that reads the budget. */
export function lockedSignOutDialog(plan: SignOutPlan): SignOutDialog {
  return {
    ...signOutDialog(
      plan.kind === "dataHome"
        ? { ...plan, canBackUp: false }
        : { ...plan, canExport: false },
    ),
    showWords: null,
  };
}

/** What a sign-out or a deletion that failed says. */
export function removalNote(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return error instanceof CleanupAfterWipeError
    ? C.signOutIncomplete
    : C.deleteFailed;
}

type Row = { disabled: boolean };

/**
 * _Se déconnecter_ always acts (it removes this phone's data, offline too);
 * _Se déconnecter partout_ and _Supprimer mon compte_ need the server and a
 * live session (_Disponible en ligne_ under them otherwise).
 */
export function accountRows(
  state: SessionState,
  { online }: { online: boolean },
): { signOut: Row; everywhere: Row; remove: Row } {
  const server = online && state.status === "signedIn";
  return {
    signOut: { disabled: false },
    everywhere: { disabled: !server },
    remove: { disabled: !server },
  };
}

/**
 * A sign-in with the button busy meanwhile: busy always ends, a throw
 * included (the keystore refusing the token), which reads as the server's
 * failure instead of leaving the screen stuck.
 */
export async function signInWhileBusy(
  setBusy: (busy: boolean) => void,
  signIn: () => Promise<SignInResult>,
): Promise<SignInResult> {
  setBusy(true);
  try {
    return await signIn();
  } catch (error) {
    return {
      ok: false,
      reason: "server",
      error:
        error instanceof ApiError
          ? error
          : new ApiError(0, "server", ERROR_MESSAGES.server),
    };
  } finally {
    setBusy(false);
  }
}

/**
 * The snackbar after the sign-out dialog's _Enregistrer une sauvegarde_ or
 * _Exporter mes données_: saved, failed, or null (the picker cancelled, or
 * the store can't write that file).
 */
export async function fileActionNote(
  kind: "backup" | "export",
  run: (() => Promise<boolean>) | undefined,
): Promise<string | null> {
  if (!run) return null;
  try {
    if (!(await run())) return null;
    return kind === "backup" ? C.backupSaved : C.exportReady;
  } catch (error) {
    if (error instanceof NeedWordsError) return SAFETY_COPY.wordsFirst;
    return kind === "backup" ? C.backupFailed : C.exportFailed;
  }
}
