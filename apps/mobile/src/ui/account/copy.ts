// Sign-in and the account's strings (09-content § Sign-in, § Account:
// signing out and deleting, § Confirmation dialogs, § Home banners).
import { WORDS_UNSURE } from "@/keys/words-unsure";

const NNBSP = " ";

export const ACCOUNT_COPY = {
  // sign-in
  tagline: "Ton budget personnel",
  google: "Continuer avec Google",
  privacy: "Confidentialité",
  cancelled: "Connexion annulée.",
  googleDown: "Google ne répond pas. Réessaie dans un instant.",
  /** Proposed (09-content § Sign-in, wave LD fixes): Credential Manager finds no Google account. */
  noGoogleAccount:
    "Aucun compte Google sur ce téléphone. Ajoute-en un dans les réglages d’Android, puis réessaie.",
  expired:
    "Ta connexion a expiré. Reconnecte-toi pour envoyer tes modifications.",
  deletionCancelled: "Ta demande de suppression est annulée.",
  /**
   * Proposed, not in 09-content yet (the lane's report asks for it): one
   * Google account per installed app (sign-in.md), so another account is
   * refused while this phone holds a budget.
   */
  otherAccount:
    "Ce téléphone garde le budget d’un autre compte Google. Déconnecte-toi d’abord dans Réglages.",
  /** Dev builds only, never Pocket copy (sign-in.md § States, Dev sign-in). */
  devEmail: "E-mail (dev)",
  /** Proposed (09-content § Sign-in, wave LD fixes): the web's revoked browser, on a phone. */
  revokedTitle: "Ce téléphone a été retiré de ton Pocket.",
  // Home's banner
  bannerHeadline: "Reconnecte-toi pour synchroniser",
  bannerAction: "Se reconnecter",
  // Réglages › Compte Google
  section: "Compte Google",
  signOut: "Se déconnecter",
  signOutEverywhere: "Se déconnecter partout",
  deleteAccount: "Supprimer mon compte",
  onlineOnly: "Disponible en ligne",
  cancel: "Annuler",
  // dialogs
  signOutTitle: `Se déconnecter${NNBSP}?`,
  signOutBody:
    "Ton budget sera effacé de cet appareil. Il reste chiffré sur le serveur et sur tes autres appareils.",
  /** Proposed (security round, the web's words): the server lists no other device, or the list isn't known. */
  signOutBodyAlone:
    "Ton budget sera effacé de cet appareil. Il reste chiffré sur le serveur.",
  dataHomeTitle: `Se déconnecter et effacer ton budget${NNBSP}?`,
  /** Its key missing, no backup can be made from it. */
  dataHomeLocked: "Ce téléphone en est la seule copie.",
  dataHomeBody:
    "Ce téléphone en est la seule copie. Enregistre d’abord une sauvegarde chiffrée.",
  saveBackup: "Enregistrer une sauvegarde",
  /** The plain export's name (09-content § Glossary, Backup file). */
  exportData: "Exporter mes données",
  typeToConfirm: "Écris SUPPRIMER pour confirmer",
  // snackbars after the sign-out dialog's file actions (09-content §
  // Snackbars, § Backups, § Notifications, export, web; the backup's failure
  // reuses the phone's own save failure)
  backupSaved: "Sauvegarde enregistrée",
  backupFailed: "Le téléphone n’a pas pu l’enregistrer. Réessaie.",
  exportReady: "Export prêt",
  exportFailed: "L’export n’a pas abouti.",
  deleteTitle: `Supprimer ton compte${NNBSP}?`,
  deleteBody:
    "Ton compte et la copie chiffrée de ton budget seront supprimés dans 30 jours. Reconnecte-toi avant pour annuler.",
  remove: "Supprimer",
  keepDataTitle: `Supprimer aussi les données de ce téléphone${NNBSP}?`,
  keep: "Garder",
  /** Proposed (security round, the web's words): 12 words nobody noted, before they go. */
  wordsUnnoted:
    "Tes 12 mots ne sont pas encore notés. Sans eux ni un autre appareil, ton budget ne pourra plus être ouvert.",
  /** Proposed (security round, the web's words): new words noted here haven't replaced the older ones. */
  wordsNotReplaced:
    "Tes nouveaux mots n’ont pas remplacé les anciens. Garde les anciens\u00a0: eux seuls ouvrent ton budget.",
  /** … nobody can say whether they have. */
  wordsUnsure: WORDS_UNSURE,
  showWords: "Voir mes mots",
  /** Proposed (security round): the budget went, something of it is still here. */
  signOutIncomplete:
    "Ton budget n’a pas pu être entièrement effacé de ce téléphone. Reconnecte-toi, puis déconnecte-toi à nouveau.",
  /** Proposed (security round): nothing went. */
  deleteFailed:
    "Les données de ce téléphone n’ont pas pu être effacées. Réessaie.",
} as const;

/**
 * Proposed (wave LD fixes): sync off and this phone not the home, so the
 * server keeps no copy: the phone that does is named instead.
 */
export const signOutBodyKept = (label: string): string =>
  `Ton budget sera effacé de cet appareil. Il reste sur ${label}.`;

/**
 * Proposed (security round, the web's words): changes that go with this
 * phone's copy, nothing can send them any more. `back`: the Pocket is synced,
 * the rest comes back.
 */
export function unsentLost(n: number, back = false): string {
  const what =
    n === 1
      ? "1 modification n’a pas été envoyée et ne pourra pas être reprise."
      : `${n} modifications n’ont pas été envoyées et ne pourront pas être reprises.`;
  return back
    ? `${what} Le reste de ton budget revient avec la synchronisation.`
    : what;
}

/** Proposed (security round, the web's words): rows under an older key, which no relay has any more. */
export const asideLost = (n: number): string =>
  n === 1
    ? "1 élément gardé de côté n’existe plus qu’ici. Il sera effacé avec le reste."
    : `${n} éléments gardés de côté n’existent plus qu’ici. Ils seront effacés avec le reste.`;

/** Proposed (security round, the web's words): the account's deletion is asked, nothing can send them any more. */
export const unsentGoes = (n: number): string =>
  n === 1
    ? "1 modification n’a pas été envoyée. Elle sera effacée avec le reste."
    : `${n} modifications n’ont pas été envoyées. Elles seront effacées avec le reste.`;

/** New words noted here that aren't surely in place: which ones to keep. */
export const wordsWaitLines = (
  waits: "unchanged" | "unsure" | null | undefined,
): string[] =>
  waits
    ? [
        waits === "unsure"
          ? ACCOUNT_COPY.wordsUnsure
          : ACCOUNT_COPY.wordsNotReplaced,
      ]
    : [];

/**
 * _3 modifications ne sont pas encore envoyées. Reconnecte-toi en ligne
 * d’abord, ou elles seront perdues._ The singular is proposed (09-content
 * gives the plural pattern only).
 */
export function unsentParagraph(n: number): string {
  return n === 1
    ? "1 modification n’est pas encore envoyée. Attends d’être en ligne pour l’envoyer, sinon elle sera effacée avec le reste."
    : `${n} modifications ne sont pas encore envoyées. Attends d’être en ligne pour les envoyer, sinon elles seront effacées avec le reste.`;
}
