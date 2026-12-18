// The keys' strings, word for word from docs/design/09-content.md (§ Keys:
// the 12 words, adding a device, unlocking; § Setup, First run and The
// owner's migration; § Settings: Synchronisation, Appareils; § Home
// banners; § Confirmation dialogs; § Snackbars), for both apps.
import { type Cents, type IsoDate, parseIsoDate } from "../domain/primitives";
import { formatDayMonth, monthName } from "../format/dates";
import { formatMoney } from "../format/money";
import { dayOrdinal, plural } from "../format/words";

export const KEYS_COPY = {
  // The 12 words
  phraseTitle: "Tes 12 mots de récupération",
  phraseIntro:
    "Écris-les sur papier, dans l’ordre. Ils rouvrent ton budget si tu perds ton téléphone.",
  phraseWarning:
    "Sans ces mots, personne ne pourra récupérer tes données, même pas nous.",
  phraseHint:
    "Pas de capture d’écran ni de note dans le téléphone : si tu le perds, tu perds aussi les mots.",
  noted: "C’est noté",
  printKit: "Imprimer le kit de récupération",
  later: "Plus tard",
  gridLabel: "Tes 12 mots",
  // Kit
  kitTitle: "Kit de récupération Pocket",
  kitAccount: "Compte Google",
  kitWords: "Tes 12 mots",
  kitHowTo:
    "Pour retrouver ton budget : installe Pocket, connecte-toi avec ce compte Google, puis choisis « J’ai mes 12 mots ».",
  kitCare:
    "Range cette feuille avec tes papiers importants. Avec ces mots et ton compte Google, on peut lire ton budget.",
  // Settings rows
  wordsRow: "Mots de récupération",
  wordsNoted: "Notés",
  wordsNotNoted: "Pas encore notés",
  changeWords: "Changer mes mots de récupération",
  changeWordsTitle: "Changer tes 12 mots ?",
  changeWordsBody:
    "Les anciens n’ouvriront plus ton budget. Ils ouvrent encore les sauvegardes faites avant aujourd’hui.",
  change: "Changer",
  cancel: "Annuler",
  // Home banner
  bannerTitle: "Note tes 12 mots de récupération",
  bannerBody: "Ils ouvrent ton budget sur un nouvel appareil.",
  bannerAction: "Les noter",
  // Adding a device: the new one
  addTitle: "Ajoute cet appareil à ton Pocket",
  addSteps: [
    "Ouvre Pocket sur ton téléphone.",
    "Va dans Réglages › Appareils › Ajouter un appareil.",
    "Scanne ce code.",
  ],
  /** The first step on a new phone: the one in hand isn't the one to open (G-17). */
  addFirstStepPhone: "Ouvre Pocket sur ton autre téléphone.",
  validFor: "Valable 5 minutes",
  expired: "Ce code a expiré.",
  newCode: "Nouveau code",
  remember: "Se souvenir de ce navigateur",
  rememberHelp:
    "Décoche-le sur un ordinateur partagé : il faudra ajouter ce navigateur à chaque visite.",
  noPhone: "Je n’ai pas mon téléphone",
  haveWords: "J’ai mes 12 mots",
  confirmOnPhone: "Confirme sur ton téléphone…",
  firstSync: "Récupération de tes données…",
  // The data home (sync.md § The data home screen; its body is local-only's)
  dataHomeTitle: "Tes données sont sur un autre appareil",
  pairingFailed: "L’ajout n’a pas abouti. Affiche un nouveau code et réessaie.",
  // Adding a device: the approving phone
  addDevice: "Ajouter un appareil",
  cameraWhy: "Pocket a besoin de l’appareil photo pour scanner le code.",
  allow: "Autoriser",
  cameraDenied: "L’appareil photo est désactivé pour Pocket.",
  openSettings: "Ouvrir les réglages",
  scannerTitle: "Scanne le code de l’autre appareil",
  notPocketCode: "Ce code n’est pas un code Pocket.",
  approveBody:
    "Il pourra lire et modifier ton budget. Tu pourras le retirer dans Appareils.",
  approveOnlyNear: "N’accepte que si cet appareil est devant toi.",
  approve: "Ajouter",
  // A code read here or by any other scanner (owner round 4)
  codeLocked: "Déverrouille Pocket pour ajouter l’appareil.",
  codeSignedOut: "Connecte-toi, puis scanne le code à nouveau.",
  codeSetup: "Termine les premiers pas, puis scanne le code à nouveau.",
  codeNoKey:
    "Ce téléphone n’a pas encore la clé de ton budget. Ajoute-le d’abord.",
  codeUsed: "Ce code a expiré ou a déjà servi. Affiche un nouveau code.",
  codeOffline: "Pas de connexion. Réessaie une fois en ligne.",
  codeOwn: "C’est le code de ce téléphone. Scanne-le avec un autre appareil.",
  // The code's public page
  codePageTitle: "Ajouter un appareil à Pocket",
  codePageBody:
    "Ce code ajoute un navigateur ou un téléphone à un budget Pocket. Ouvre-le sur le téléphone où Pocket est installé.",
  openInPocket: "Ouvrir dans Pocket",
  codeIncomplete: "Ce code est incomplet. Scanne-le à nouveau.",
  // The 12 words typed
  entryTitle: "J’ai mes 12 mots",
  entryHint: "Avec ou sans accents. Les 4 premières lettres suffisent.",
  wrongWords: "Ces mots n’ouvrent pas ce Pocket. Vérifie leur ordre.",
  wordsNotYet:
    "Tes mots ne peuvent pas encore être vérifiés. Ouvre Pocket sur le téléphone qui garde ton budget, puis réessaie.",
  openBudget: "Ouvrir mon budget",
  // The web's locked pages
  lockedTitle: "Ce navigateur ne garde pas ta clé",
  lockedBody:
    "Tu as choisi de ne pas t’en souvenir. Ajoute-le à nouveau avec ton téléphone, ou tape tes 12 mots.",
  scanWithPhone: "Scanner avec mon téléphone",
  signOut: "Se déconnecter",
  revokedTitle: "Ce navigateur a été retiré de ton Pocket.",
  addAgain: "L’ajouter à nouveau",
  // Android, store present and key missing
  keyMissingTitle: "La clé de ton budget n’est plus sur ce téléphone.",
  keyMissingBody:
    "Ça arrive après un transfert de téléphone. Retrouve ton budget avec un autre appareil ou tes 12 mots.",
  addThisDevice: "Ajouter cet appareil",
  // Devices
  devicesTitle: "Appareils",
  thisDevice: "Cet appareil",
  rename: "Renommer",
  revoke: "Retirer cet appareil",
  deviceName: "Nom de l’appareil",
  save: "Enregistrer",
  revokeBody:
    "Il ne pourra plus rien recevoir ni envoyer. Ce qu’il affiche déjà y reste.",
  lostOrStolen: "Il a été perdu ou volé",
  lostOrStolenHelp:
    "Pocket change alors la clé de ton budget, pour que l’appareil retiré ne puisse plus rien lire de nouveau.",
  revokeAction: "Retirer",
  online: "Disponible en ligne",
  // Synchronisation
  syncTitle: "Synchronisation",
  syncSwitch: "Synchroniser mes appareils",
  nextStep: "Ajoute ton ordinateur : ouvre pocket-app.fr et scanne le code.",
  // First run (Android)
  firstRunTitle: "Où garder ton budget ?",
  syncedChoice: "Sur tes appareils, synchronisé",
  syncedHelp:
    "Chiffré sur ce téléphone avant d’être envoyé : le serveur ne peut pas le lire. Tu le retrouves sur ton ordinateur et sur un nouveau téléphone.",
  recommended: "Recommandé",
  phoneChoice: "Garder sur ce téléphone",
  phoneHelp:
    "Rien ne part sur le serveur. Sans sauvegarde, perdre ce téléphone, c’est perdre ton budget.",
  changeLater: "Tu pourras changer dans Réglages › Synchronisation.",
  continue: "Continuer",
  // The owner's migration
  migrateTitle: "Pocket passe en mode chiffré",
  migrateSteps: [
    "Envoi des opérations en attente",
    "Copie de ton budget sur ce téléphone",
    "Vérification des chiffres",
  ],
  migrateFailed:
    "Les chiffres ne correspondent pas. Rien n’a été changé : Pocket fonctionne comme avant.",
  retry: "Réessayer",
} as const;

/** _ajouté le 12 déc._: after a device's meta when another one has its name. */
export function addedMeta(day: IsoDate): { text: string; spoken: string } {
  const [, month, d] = parseIsoDate(day);
  return {
    text: `ajouté le ${formatDayMonth(day)}`,
    spoken: `ajouté le ${dayOrdinal(d)} ${monthName(month, "long")}`,
  };
}
/** _Mot n° 3_ (1-based). */
export const wordLabel = (n: number): string => `Mot n° ${n}`;
/** _« abeil » n’est pas dans la liste._ */
export const notInList = (typed: string): string =>
  `« ${typed} » n’est pas dans la liste.`;
/** _Créé le 11 décembre 2026_ */
export const kitCreated = (date: string): string => `Créé le ${date}`;
/** _Ajouter « Firefox sur Mac » à ton Pocket ?_ */
export const approveTitle = (label: string): string =>
  `Ajouter « ${label} » à ton Pocket ?`;
/** _Firefox sur Mac ajouté_ */
export const deviceAdded = (label: string): string => `${label} ajouté`;
/** _Retirer « Pixel 6 » ?_ */
export const revokeTitle = (label: string): string => `Retirer « ${label} » ?`;
/** _Pixel 6 retiré_, _Pixel 6 retiré, nouvelle clé en place_ */
export const deviceRevoked = (label: string, rotated: boolean): string =>
  rotated ? `${label} retiré, nouvelle clé en place` : `${label} retiré`;
/** _Nouvelle clé : rechiffrement de ton budget… 42 %_ */
export const rotationProgress = (percent: number): string =>
  `Nouvelle clé : rechiffrement de ton budget… ${percent} %`;
/** _42 %_ */
export const percentText = (fraction: number): string =>
  `${Math.max(0, Math.min(100, Math.floor(fraction * 100)))} %`;
/** _Plus d’actions pour Pixel 8_ */
export const moreActionsFor = (label: string): string =>
  `Plus d’actions pour ${label}`;
/** _Tout est là : 507,85 € à dépenser jusqu’au 4 janvier, comme avant._ */
export function migrationPassed(forecast: Cents, until: IsoDate): string {
  return `Tout est là : ${formatMoney(forecast)} à dépenser jusqu’au ${dayMonth(until)}, comme avant.`;
}

/** _4 janvier_, _1er décembre_. */
export function dayMonth(date: IsoDate): string {
  const [, month, day] = parseIsoDate(date);
  return `${dayOrdinal(day)} ${monthName(month, "long")}`;
}

/** _11 décembre 2026_ (the kit's _Créé le_). */
export function dayMonthYear(date: IsoDate): string {
  return `${dayMonth(date)} ${parseIsoDate(date)[0]}`;
}

/**
 * _Réglages › Synchronisation_'s meta line (sync.md § The section in
 * Réglages), in the range line's words: _Chiffrée de bout en bout · à
 * jour_, _… · envoi…_, _… · hors ligne · 3 en attente_, _… · 3 non
 * envoyées_ (one: _1 non envoyée_).
 */
export function syncStatusMeta(state: string | null, unsent: number): string {
  const e2e = "Chiffrée de bout en bout";
  // `syncing` on the web, `sending` on Android.
  if (state === "syncing" || state === "sending") return `${e2e} · envoi…`;
  if (state === "offline") {
    return unsent > 0
      ? `${e2e} · hors ligne · ${unsent} en attente`
      : `${e2e} · hors ligne`;
  }
  if (state === "failed" && unsent > 0) {
    return `${e2e} · ${unsent} ${plural(unsent, "non envoyée")}`;
  }
  return `${e2e} · à jour`;
}

/**
 * The quarantine (09-content, sync status): _3 éléments ne peuvent pas être
 * lus sur cet appareil. Ils sont gardés de côté._ (one: _1 élément ne peut
 * pas être lu…_). It counts rows a newer Pocket wrote and rows of an older
 * key that a restored aside brought back, which no update opens: so it
 * promises no update.
 */
export const quarantineLine = (n: number): string =>
  n === 1
    ? "1 élément ne peut pas être lu sur cet appareil. Il est gardé de côté."
    : `${n} éléments ne peuvent pas être lus sur cet appareil. Ils sont gardés de côté.`;
