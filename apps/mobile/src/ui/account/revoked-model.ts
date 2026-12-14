// A phone removed from the Pocket (devices.md § This phone revoked): the
// web's _Ce navigateur a été retiré de ton Pocket._ with _téléphone_, and
// the same two actions, _L’ajouter à nouveau_ (sign in again, then the
// first run pairs it) and _Se déconnecter_.
import { KEYS_COPY } from "@pocket/shared";
import { ACCOUNT_COPY as C } from "./copy";

/** The screen's route (routes.ts lists it behind the sign-in gate). */
export const REVOKED_ROUTE = "/revoked";

export type RevokedView = {
  title: string;
  addAgain: { label: string; href: "/sign-in" };
  signOut: string;
};

export function revokedView(): RevokedView {
  return {
    title: C.revokedTitle,
    addAgain: { label: KEYS_COPY.addAgain, href: "/sign-in" },
    signOut: KEYS_COPY.signOut,
  };
}
