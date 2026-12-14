// Cloud Sync on the web (local-first design §8; docs/design/screens/sync.md):
// the rules and the words, pure. A browser is never the data home: with sync
// off it shows the data-home screen in place of the app, and its switch only
// turns sync off, naming an Android phone as the home.
import {
  type ApiClient,
  type Device,
  type IsoDate,
  type MeResponse,
  NARROW_NBSP as N,
  type PocketInfo,
  NBSP as S,
} from "@pocket/shared";

export type WebModeScreen = "normal" | "dataHome";

/** What this browser shows for the Pocket's mode: the app, or the data-home screen. */
export function webModeScreen(pocket: PocketInfo): WebModeScreen {
  return pocket.syncMode === "local" ? "dataHome" : "normal";
}

/** The phones that can keep the budget (step 1): live Android devices, the most recently seen first. */
export function homePhones(me: MeResponse): Device[] {
  return me.devices
    .filter((d) => d.platform === "android" && d.revokedAt === null)
    .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));
}

/**
 * How recently the chosen phone must have been seen to count as online: the
 * server stamps a device's `lastSeenAt` at most once an hour, so a phone
 * that opened Pocket within the hour counts. Opening Pocket on a phone not
 * seen for longer stamps it at once, which is what _Ouvre Pocket dessus,
 * puis réessaie._ asks.
 */
export const PHONE_SEEN_WITHIN_MS = 65 * 60_000;

/** Whether the chosen phone counts as online for turning sync off (step 1's check). */
export function phoneReady(
  phone: Pick<Device, "lastSeenAt">,
  nowMs: number,
): boolean {
  return nowMs - Date.parse(phone.lastSeenAt) <= PHONE_SEEN_WITHIN_MS;
}

/**
 * How far before the home's last contact this browser's changes count as
 * ones the home may lack. The server keeps no device's pull position yet:
 * a phone seen at 10:30 pulled at its launch what was sent before it, give
 * or take the clocks; what this browser wrote after 10:25 may never have
 * reached it. The phone's rule too (`apps/mobile/src/sync-mode/mode.ts`).
 */
export const HOME_PULL_MARGIN_MS = 5 * 60_000;

/** The clock from which this browser's changes may be missing on `home`. */
export function unconfirmedSince(home: Pick<Device, "lastSeenAt">): number {
  return Date.parse(home.lastSeenAt) - HOME_PULL_MARGIN_MS;
}

/**
 * Step 3's _Désactiver_ from a browser, which is never the home (design
 * §8.3, Review Focus 4): nothing shows the phone pulled what this browser
 * sent, so nothing is pushed just to be deleted. `POST pocket/sync-mode
 * {local, phone}` (the server deletes its copy, and refuses every push
 * after), then this browser's own changes since `unconfirmedSince(phone)`
 * go back among the unsent ones: the data-home screen lists them with their
 * export, and only SUPPRIMER deletes them. Resolves with how many wait.
 */
export async function turnOffFromBrowser(deps: {
  api: Pick<ApiClient, "pocketSyncMode">;
  phone: Pick<Device, "id" | "lastSeenAt">;
  keepOwnUnsent(sinceMs: number): Promise<number>;
}): Promise<number> {
  await deps.api.pocketSyncMode({
    body: { mode: "local", homeDeviceId: deps.phone.id },
  });
  return deps.keepOwnUnsent(unconfirmedSince(deps.phone));
}

/** `pocket-2026-12-11.pocket` (09-content § Backups). */
export function backupFileName(today: IsoDate): string {
  return `pocket-${today}.pocket`;
}

// 09-content § Sync mode, § Confirmation dialogs, § Snackbars.
export const SYNC_MODE_COPY = {
  switchLabel: "Synchroniser mes appareils",
  online: "Disponible en ligne",
  offTitle: "Désactiver la synchronisation",
  step1Title: `Quel appareil garde ton budget${N}?`,
  step1Note: `Un navigateur ne peut pas être la seule copie${S}: choisis un téléphone.`,
  step2Title: "Sauvegarde chiffrée",
  step2Checkbox: "Enregistrer une sauvegarde d’abord",
  step2Unchecked:
    "Sans sauvegarde, perdre ce téléphone, c’est perdre ton budget.",
  wordsFirst: "Une sauvegarde s’ouvre avec tes 12 mots. Note-les d’abord.",
  step3Title: `Désactiver la synchronisation${N}?`,
  step3Body:
    "Les autres appareils ne verront plus tes données. La copie chiffrée sur le serveur sera supprimée.",
  turnOff: "Désactiver",
  continue: "Continuer",
  back: "Retour",
  cancel: "Annuler",
  turnedOff: "Synchronisation désactivée",
  backupSaved: "Sauvegarde enregistrée",
  failed: "Ça n’a pas abouti. Réessaie.",
  // The data-home screen.
  dataHomeTitle: "Tes données sont sur un autre appareil",
  howToBefore: "Pour les retrouver ici : sur ton téléphone, ouvre ",
  howToPath: "Réglages › Synchronisation",
  howToAfter: " et active-la. Puis reviens ici.",
  turnedOn: "J’ai activé la synchronisation",
  installApp: "Installer l’app Android",
  signOut: "Se déconnecter",
  // The changes this browser couldn't send.
  exportChanges: "Exporter ces modifications",
  deleteChanges: "Les supprimer",
  deleteChangesBody: "Elles ne sont que sur ce navigateur.",
  remove: "Supprimer",
  typeToConfirm: "Écris SUPPRIMER pour confirmer",
  exportData: "Exporter mes données",
  exportReady: "Export prêt",
  exportFailed: "L’export n’a pas abouti.",
} as const;

/** _Étape 2 sur 3_. */
export const stepLabel = (n: number): string => `Étape ${n} sur 3`;

/** Step 1's note when the chosen phone isn't online (09-content § Sync mode). */
export const mustBeOnline = (label: string): string =>
  `${label} doit être en ligne et à jour. Ouvre Pocket dessus, puis réessaie.`;

/** Step 2's help: the home will be the only copy. */
export const backupHelp = (label: string): string =>
  `Après ça, ${label} sera la seule copie de ton budget. La sauvegarde s’ouvre avec tes 12 mots.`;

/** _J’ai activé la synchronisation_ while it is still off (snackbar). */
export const stillOff = (label: string): string =>
  `La synchronisation est toujours désactivée sur ${label}.`;

/** The data-home screen's body; `seen` is the spoken meta (_vu il y a 2 jours_). */
export const dataHomeBody = (label: string, seen: string): string =>
  `Ton Pocket est sur ton téléphone ${label} (${seen}). La synchronisation est désactivée, donc cet appareil ne peut pas les voir.`;

/** The card for changes this device couldn't send; the singular follows its plural. */
export function unsentCard(n: number, label: string): string {
  const what =
    n === 1
      ? "1 modification n’a pas pu être envoyée"
      : `${n} modifications n’ont pas pu être envoyées`;
  return `${what}${S}: la synchronisation a été désactivée sur ${label}.`;
}

/** _Supprimer ces 3 modifications ?_ */
export function unsentDeleteTitle(n: number): string {
  return n === 1
    ? `Supprimer cette modification${N}?`
    : `Supprimer ces ${n} modifications${N}?`;
}

/** The typed word that deletes changes that exist nowhere else. */
export const DELETE_WORD = "SUPPRIMER";

export function deleteConfirmed(typed: string): boolean {
  return typed.trim() === DELETE_WORD;
}
