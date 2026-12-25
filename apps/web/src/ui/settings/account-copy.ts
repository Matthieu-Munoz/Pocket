// Réglages' _Compte Google_ (settings.md § Compte Google; 09-content
// § Account: signing out and deleting, § Confirmation dialogs).
import { NARROW_NBSP as N, plural } from "@pocket/shared";

export const ACCOUNT_COPY = {
  section: "Compte Google",
  signOut: "Se déconnecter",
  signOutEverywhere: "Se déconnecter partout",
  deleteAccount: "Supprimer mon compte",
  signOutTitle: `Se déconnecter${N}?`,
  signOutBody:
    "Ton budget sera effacé de cet appareil. Il reste chiffré sur le serveur et sur tes autres appareils.",
  /** No other device in the Pocket, or no list of them (proposed, security round). */
  signOutBodyAlone:
    "Ton budget sera effacé de cet appareil. Il reste chiffré sur le serveur.",
  deleteTitle: `Supprimer ton compte${N}?`,
  deleteBody:
    "Ton compte et la copie chiffrée de ton budget seront supprimés dans 30 jours. Reconnecte-toi avant pour annuler.",
  deleteField: "Écris SUPPRIMER pour confirmer",
  deleteConfirm: "Supprimer",
  /** After the deletion is asked: this browser's copy goes too, or stays (the phone says _ce téléphone_). */
  deleteLocalTitle: `Supprimer aussi les données de ce navigateur${N}?`,
  deleteLocalConfirm: "Supprimer",
  deleteLocalKeep: "Garder",
  /** Something is still here (proposed, security round); _Supprimer_ tries again. */
  deleteLocalFailed:
    "Les données de ce navigateur n’ont pas pu être effacées. Réessaie.",
  /** Words made here and never noted go with this browser's copy (proposed, security round). */
  wordsNotNoted:
    "Tes 12 mots ne sont pas encore notés. Sans eux ni un autre appareil, ton budget ne pourra plus être ouvert.",
  showWords: "Voir mes mots",
  cancel: "Annuler",
} as const;

/** The typed word that enables _Supprimer_. */
export const DELETE_WORD = "SUPPRIMER";

export function deleteConfirmed(typed: string): boolean {
  return typed.trim() === DELETE_WORD;
}

/**
 * The sign-out dialog's second paragraph while changes wait to be sent:
 * _3 modifications ne sont pas encore envoyées. Reconnecte-toi en ligne
 * d’abord, ou elles seront perdues._ Null when nothing waits.
 */
export function signOutUnsentLine(
  unsent: number,
  /** The session is still open: they can still go. */
  sendable = true,
): string | null {
  if (unsent <= 0) return null;
  if (!sendable)
    return plural(
      unsent,
      "1 modification n’a pas été envoyée. Elle sera effacée avec le reste.",
      `${unsent} modifications n’ont pas été envoyées. Elles seront effacées avec le reste.`,
    );
  if (unsent === 1) {
    return "1 modification n’est pas encore envoyée. Attends d’être en ligne pour l’envoyer, sinon elle sera effacée avec le reste.";
  }
  return `${unsent} modifications ne sont pas encore envoyées. Attends d’être en ligne pour les envoyer, sinon elles seront effacées avec le reste.`;
}
