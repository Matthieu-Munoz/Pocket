// The backup's and the app lock's words, from 09-content (§ Backups, § Month
// close, § Settings: Synchronisation, Appareils, Sécurité, § Keys).
export const SAFETY_COPY = {
  // Réglages › Synchronisation, sync off
  syncTitle: "Synchronisation",
  syncOff: "Ton budget est seulement sur ce téléphone.",
  backupRow: "Sauvegarde chiffrée",
  never: "Jamais",
  saveNow: "Sauvegarder maintenant",
  restoreRow: "Restaurer une sauvegarde",
  // Mes données
  plainWarning: "Ce fichier est lisible par qui l’ouvre.",
  // Saving
  /** Proposed (security round): the words' fields, when a backup needs them typed. */
  wordsTyped: "Tape tes 12 mots pour enregistrer la sauvegarde.",
  wordsFirst: "Une sauvegarde s’ouvre avec tes 12 mots. Note-les d’abord.",
  saved: "Sauvegarde enregistrée",
  saveFailed: "Le téléphone n’a pas pu l’enregistrer. Réessaie.",
  // The close's last step, sync off
  noBackupYet: "Aucune sauvegarde pour l’instant.",
  // Restoring
  restoreTitle: "Restaurer une sauvegarde",
  stepFile: "Choisis le fichier .pocket",
  stepWords: "J’ai mes 12 mots",
  wordsHint: "Avec ou sans accents. Les 4 premières lettres suffisent.",
  restore: "Restaurer",
  restoring: "Restauration…",
  notBackup: "Ce fichier n’est pas une sauvegarde Pocket.",
  wrongWords: "Ces mots n’ouvrent pas cette sauvegarde.",
  online: "Disponible en ligne",
  // Sécurité
  securityTitle: "Sécurité",
  lockSwitch: "Verrouiller Pocket",
  lockHelp:
    "Empreinte ou code du téléphone, à l’ouverture et après 5 minutes sans Pocket.",
  noScreenLock: "Ajoute d’abord un verrouillage d’écran à ton téléphone.",
  openSettings: "Ouvrir les réglages",
  promptOn: "Verrouiller Pocket",
  promptOff: "Ne plus verrouiller Pocket",
  // The lock screen
  locked: "Pocket est verrouillé",
  unlock: "Déverrouiller",
  prompt: "Déverrouiller Pocket",
  /** Proposed (security round, the phone only): the lock's setting can't be read. */
  lockUnread:
    "Pocket ne peut pas lire le réglage du verrouillage. Déverrouille-le avec ton empreinte ou le code du téléphone, ou déconnecte-toi.",
} as const;
