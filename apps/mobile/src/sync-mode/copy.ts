// Cloud Sync on and off, the data home and the old phone on Android
// (09-content § Sync mode, § Settings: Synchronisation, § Confirmation
// dialogs, § Snackbars, § Backups).
import { NARROW_NBSP as N, percentText, NBSP as S } from "@pocket/shared";

export const SYNC_MODE_COPY = {
  switchLabel: "Synchroniser mes appareils",
  offMeta: "Ton budget est seulement sur ce téléphone.",
  online: "Disponible en ligne",
  // Turning on
  onTitle: `Activer la synchronisation${N}?`,
  onBody: `Ton budget est chiffré sur ce téléphone, puis envoyé${S}: le serveur ne peut pas le lire. Ensuite, tu pourras ajouter ton ordinateur ou un nouveau téléphone.`,
  turnOn: "Activer",
  uploadName: "Envoi chiffré de tes données",
  turnedOn: "Synchronisation activée",
  // Turning off
  step1Title: `Quel appareil garde ton budget${N}?`,
  thisDevice: "Cet appareil",
  /** Proposed (wave LD fixes): step 1's phone that hasn't pulled everything yet. */
  notCaughtUpMeta: `Pas à jour${S}: ouvre Pocket sur ce téléphone.`,
  step2Title: "Sauvegarde chiffrée",
  step2Checkbox: "Enregistrer une sauvegarde d’abord",
  step2Unchecked:
    "Sans sauvegarde, perdre ce téléphone, c’est perdre ton budget.",
  wordsFirst: "Une sauvegarde s’ouvre avec tes 12 mots. Note-les d’abord.",
  step3Title: `Désactiver la synchronisation${N}?`,
  step3Body:
    "Les autres appareils ne verront plus tes données. La copie chiffrée sur le serveur sera supprimée.",
  turnOff: "Désactiver",
  turnedOff: "Synchronisation désactivée",
  continue: "Continuer",
  cancel: "Annuler",
  // Another phone, after
  stoppedBodyTail: "Ce téléphone n’en a plus qu’une ancienne copie.",
  exportData: "Exporter mes données",
  deleteData: "Supprimer les données de cet appareil",
  deleteDataTitle: `Supprimer les données de ce téléphone${N}?`,
  deleteDataBody:
    "Exporte-les d’abord si tu veux les garder. Ça ne peut pas être annulé.",
  remove: "Supprimer",
  exportChanges: "Exporter ces modifications",
  deleteChanges: "Les supprimer",
  unsentDeleteBody: "Elles ne sont que sur ce téléphone.",
  typeToConfirm: "Écris SUPPRIMER pour confirmer",
  /** Proposed (wave LD fixes): a stopped phone once the Pocket is `cloud` again. */
  backOn: "La synchronisation est de nouveau activée.",
  /** Proposed (wave LD fixes): its copy deleted, then pairing. */
  addThisDevice: "Ajouter cet appareil",
  // The data-home screen
  dataHomeTitle: "Tes données sont sur un autre appareil",
  howToBefore: `Pour les retrouver ici${S}: sur ton téléphone, ouvre `,
  howToPath: "Réglages › Synchronisation",
  howToAfter: " et active-la. Puis reviens ici.",
  checkAgain: "J’ai activé la synchronisation",
  noPhone: "Je n’ai plus ce téléphone",
  restore: "Restaurer une sauvegarde",
  restoreHelp: "Un fichier .pocket et tes 12 mots.",
  fresh: "Recommencer à zéro sur cet appareil",
  freshTitle: `Recommencer à zéro${N}?`,
  freshField: "Écris RECOMMENCER pour confirmer",
  freshConfirm: "Recommencer",
  // The old phone
  notHomeTitle: "Cet appareil n’est plus celui de ton Pocket.",
  notHomeBody: "Tes données y restent tant que tu ne les supprimes pas.",
  saveBackup: "Enregistrer une sauvegarde",
  keepData: "Garder les données de cet appareil",
  keepTitle: `Garder les données de cet appareil${N}?`,
  keepConfirm: "Garder celles-ci",
  // Snackbars
  backupSaved: "Sauvegarde enregistrée",
  backupFailed: "Le téléphone n’a pas pu l’enregistrer. Réessaie.",
  exportReady: "Export prêt",
  exportFailed: "L’export n’a pas abouti.",
  /** Proposed (the web's step failure): a request that didn't go through. */
  failed: "Ça n’a pas abouti. Réessaie.",
} as const;

/** _Étape 2 sur 3_. */
export const stepLabel = (n: number): string => `Étape ${n} sur 3`;

/** _Envoi chiffré de tes données… 42 %_ */
export const uploadProgress = (fraction: number): string =>
  `${SYNC_MODE_COPY.uploadName}… ${percentText(fraction)}`;

export const mustBeOnline = (label: string): string =>
  `${label} doit être en ligne et à jour. Ouvre Pocket dessus, puis réessaie.`;

export const backupHelp = (label: string): string =>
  `Après ça, ${label} sera la seule copie de ton budget. La sauvegarde s’ouvre avec tes 12 mots.`;

export const stoppedTitle = (label: string): string =>
  `Synchronisation désactivée sur ${label}`;

/** `label` null: that phone was removed (`dataHomeBody`). */
export const stoppedBody = (label: string | null): string =>
  `${label === null ? dataHomeBody(null, "") : `Ton budget est maintenant seulement sur ${label}.`} ${SYNC_MODE_COPY.stoppedBodyTail}`;

export function unsentCard(n: number, label: string): string {
  const what =
    n === 1
      ? "1 modification n’a pas pu être envoyée"
      : `${n} modifications n’ont pas pu être envoyées`;
  return `${what}${S}: la synchronisation a été désactivée sur ${label}.`;
}

/**
 * Proposed (wave LD fixes): sync turned off from this phone, another one
 * chosen as the home, which may not have pulled these.
 */
export function unsentCardHere(n: number, label: string): string {
  return n === 1
    ? `1 modification n’a peut-être pas atteint ${label}.`
    : `${n} modifications n’ont peut-être pas atteint ${label}.`;
}

/** Proposed (wave LD fixes): the server refused the chosen home (409 `home_not_caught_up`). */
export const homeNotCaughtUp = (label: string): string =>
  `${label} n’est pas à jour. Ouvre Pocket sur ce téléphone, puis réessaie.`;

/** The server's words (409 `home_stopped`): a stopped phone can't be the home. */
export const homeStopped = (label: string): string =>
  `${label} ne peut plus garder ton budget. Choisis un autre téléphone.`;

export function unsentDeleteTitle(n: number): string {
  return n === 1
    ? `Supprimer cette modification${N}?`
    : `Supprimer ces ${n} modifications${N}?`;
}

/** `label` null: the phone that kept the budget was removed (proposed, the web's words). */
export const dataHomeBody = (label: string | null, seen: string): string =>
  label === null
    ? "La synchronisation est désactivée, et le téléphone qui gardait ton budget n’est plus dans ton Pocket."
    : `Tes données sont sur ${label ? `ton téléphone ${label}${seen ? ` (${seen})` : ""}` : "ton autre téléphone"}. La synchronisation y est désactivée\u00a0: cet appareil ne peut pas les voir.`;

/** _J’ai activé la synchronisation_ while it is still off; `label` null: no phone keeps the budget any more (the web's words). */
export const stillOff = (label: string | null): string =>
  label
    ? `La synchronisation est toujours désactivée sur ${label}.`
    : "La synchronisation est toujours désactivée.";

export const freshHelp = (label: string): string =>
  `Le budget de ${label} ne viendra pas ici.`;

export const freshBody = (label: string): string =>
  `Ce téléphone devient celui de ton Pocket, avec un budget vide. Celui de ${label} ne viendra pas ici, même s’il revient.`;

export const keepBody = (label: string): string =>
  `La synchronisation sera activée ici. Le budget commencé sur ${label} sera supprimé.`;

/** _Écris SUPPRIMER pour confirmer_: the word exactly (the sign-out's rule). */
export function deleteConfirmed(typed: string): boolean {
  return typed.trim() === "SUPPRIMER";
}

/** _Écris RECOMMENCER pour confirmer_: accents and case ignored (sync.md). */
export function restartConfirmed(typed: string): boolean {
  return (
    typed.normalize("NFD").replace(/\p{M}/gu, "").trim().toUpperCase() ===
    "RECOMMENCER"
  );
}
