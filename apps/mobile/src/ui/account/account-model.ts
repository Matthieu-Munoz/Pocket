// The sign-in screen's note, Home's session banner and the account section's
// dialogs as plain values (screens/sign-in.md § States, settings.md § Compte
// Google, home.md § Banners).
import { ERROR_MESSAGES, rateLimitedMessage } from "@pocket/shared";
import type { SessionState, SignInResult, SignOutPlan } from "@/data/auth";
import { ACCOUNT_COPY as C, unsentParagraph } from "./copy";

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
    case "otherAccount":
      return C.otherAccount;
    case "server": {
      const { error } = result;
      if (error.code === "not_allowed") return ERROR_MESSAGES.not_allowed;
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
};

export function signOutDialog(plan: SignOutPlan): SignOutDialog {
  if (plan.kind === "dataHome")
    return {
      title: C.dataHomeTitle,
      body: [C.dataHomeBody],
      confirm: C.signOut,
      confirmIsError: true,
      typed: true,
      backup: plan.canBackUp ? C.saveBackup : null,
    };
  return {
    title: C.signOutTitle,
    body:
      plan.unsent > 0
        ? [C.signOutBody, unsentParagraph(plan.unsent)]
        : [C.signOutBody],
    confirm: C.signOut,
    confirmIsError: plan.unsent > 0,
    typed: false,
    backup: null,
  };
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
