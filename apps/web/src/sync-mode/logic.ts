// Cloud Sync on the web (local-first design §8; docs/design/screens/sync.md):
// the rules and the words, pure. A browser is never the data home: with sync
// off it shows the data-home screen in place of the app, and its switch only
// turns sync off, naming an Android phone as the home.
import {
  type ApiClient,
  ApiError,
  type Device,
  homeNotCaughtUpMessage,
  type Id,
  type IsoDate,
  type MeResponse,
  NARROW_NBSP as N,
  type PocketInfo,
  plural,
  NBSP as S,
} from "@pocket/shared";

export type WebModeScreen = "normal" | "dataHome" | "stopped";

/** What this browser shows for the Pocket's mode: the app, or the data-home screen. */
export function webModeScreen(pocket: PocketInfo): WebModeScreen {
  return pocket.syncMode === "local" ? "dataHome" : "normal";
}

/**
 * What this browser shows: with sync off, the data-home screen; with sync
 * on, the stopped screen when this browser's copy froze as sync went off
 * (`stoppedAt`) and it still holds that copy (design §8.3: it never syncs
 * again). `pulled`: this browser's store had pulled to the end once when
 * `me` was read. A new copy (paired again after its old one was deleted)
 * hasn't: it says so as its store opens, which clears the server's mark.
 */
export function browserScreen(
  me: MeResponse,
  opts: { pulled: boolean },
): WebModeScreen {
  if (me.pocket.syncMode === "local") return "dataHome";
  const self = me.devices.find((d) => d.id === me.deviceId);
  return self?.stoppedAt && opts.pulled ? "stopped" : "normal";
}

/**
 * The phones that can keep the budget (step 1): live Android devices, the
 * most recently seen first. A phone whose copy froze when sync went off
 * with another home (`stoppedAt`) can't: it holds an old budget.
 */
export function homePhones(me: MeResponse): Device[] {
  return me.devices
    .filter(
      (d) => d.platform === "android" && d.revokedAt === null && !d.stoppedAt,
    )
    .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));
}

/**
 * Step 1's phones, read once this browser's own changes are sent (G-30):
 * opening Réglages can log automatic entries, and a phone that lacks them
 * is said behind here rather than refused at step 3. A push that fails
 * lists them all the same: the server checks again when sync goes off.
 */
export async function phonesAfterPush(deps: {
  push: () => Promise<unknown>;
  me: () => Promise<MeResponse>;
}): Promise<{ phones: Device[]; pocketId: Id }> {
  await deps.push().catch(() => undefined);
  const me = await deps.me();
  return { phones: homePhones(me), pocketId: me.pocket.id };
}

/** A phone that hasn't pulled the relay's newest change: listed, disabled (_Pas à jour…_). */
export function phoneBehind(phone: Pick<Device, "caughtUp">): boolean {
  return phone.caughtUp === false;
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
 * Sync turned off from this browser, kept per Pocket in `localStorage`
 * until this browser's copy is deleted: the home it named, what the home had
 * pulled (the server's answer; null until it came) and whether this
 * browser's own changes the home may lack went back among the unsent ones
 * (`kept`). Written before the request, so a tab closed in between loses
 * nothing: the gate runs the keep again (`pendingKeep`). The data-home card
 * then says only what is known (_n’ont peut-être pas atteint Pixel 8_).
 */
export type TurnedOffHere = {
  homeId: Id;
  homeLabel: string;
  pulledSeq: number | null;
  kept: boolean;
  /** A mode read started before this failure cannot settle its outcome. */
  interrupted?: true;
  /** A Web Lock covers the lifetime of this provisional request. */
  locked?: true;
};

export const turnedOffKey = (pocketId: Id): string =>
  `pocket.turnedOffHere.${pocketId}`;

export function readTurnedOffHere(
  storage: Pick<Storage, "getItem">,
  pocketId: Id,
): TurnedOffHere | null {
  return parseTurnedOffHere(storage.getItem(turnedOffKey(pocketId)));
}

function parseTurnedOffHere(raw: string | null): TurnedOffHere | null {
  if (!raw) return null;
  try {
    const mark = JSON.parse(raw) as Partial<TurnedOffHere> | null;
    if (
      !mark ||
      typeof mark.homeId !== "string" ||
      typeof mark.homeLabel !== "string" ||
      typeof mark.kept !== "boolean"
    ) {
      return null;
    }
    return {
      homeId: mark.homeId as Id,
      homeLabel: mark.homeLabel,
      pulledSeq: typeof mark.pulledSeq === "number" ? mark.pulledSeq : null,
      kept: mark.kept,
      ...(mark.interrupted === true && { interrupted: true }),
      ...(mark.locked === true && { locked: true }),
    };
  } catch {
    return null;
  }
}

export function writeTurnedOffHere(
  storage: Pick<Storage, "setItem" | "removeItem">,
  pocketId: Id,
  mark: TurnedOffHere | null,
): void {
  if (mark) storage.setItem(turnedOffKey(pocketId), JSON.stringify(mark));
  else storage.removeItem(turnedOffKey(pocketId));
}

/**
 * A refusal only undoes this request. A retry may cover a lost answer, or a
 * different tab may already have started or finished keeping its changes.
 * Even two simultaneous requests for the same phone need distinct marks.
 */
export function turnOffWriter(
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">,
  pocketId: Id,
) {
  const key = turnedOffKey(pocketId);
  const previous = storage.getItem(key);
  let written: string | undefined;
  return (mark: TurnedOffHere | null) => {
    if (written !== undefined && storage.getItem(key) !== written) return;
    if (
      !mark ||
      (mark.interrupted &&
        previous !== null &&
        parseTurnedOffHere(previous)?.kept !== true)
    ) {
      if (previous === null) storage.removeItem(key);
      else storage.setItem(key, previous);
      return;
    }
    written = JSON.stringify(
      mark.pulledSeq === null ? { ...mark, attempt: Math.random() } : mark,
    );
    storage.setItem(key, written);
  };
}

type MarkStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Never allow an overlapping tab to replace a live POST's marker. */
export async function turnOffFromTab(
  storage: MarkStorage,
  pocketId: Id,
  deps: Omit<Parameters<typeof turnOffFromBrowser>[0], "mark">,
  locks = globalThis.navigator?.locks,
): Promise<number | null> {
  const request = () => {
    const write = turnOffWriter(storage, pocketId);
    return turnOffFromBrowser({
      ...deps,
      mark: (mark) =>
        write(
          locks && mark?.pulledSeq === null && !mark.interrupted
            ? { ...mark, locked: true }
            : mark,
        ),
    });
  };
  if (!locks) return request();
  return locks.request(
    turnedOffKey(pocketId),
    { ifAvailable: true },
    (lock) => {
      if (!lock) throw new Error("sync-mode: turn-off already in progress");
      return request();
    },
  );
}

/**
 * A tab may have closed before it could record the outcome. Only the next
 * owner of its lock may pronounce that request interrupted. The fresh mode
 * read must still agree and find the exact same mark to release a wipe.
 */
export async function beforeModeRead(
  storage: MarkStorage,
  pocketId: Id,
  locks = globalThis.navigator?.locks,
): Promise<string | null> {
  const key = turnedOffKey(pocketId);
  const raw = storage.getItem(key);
  const mark = parseTurnedOffHere(raw);
  if (!raw || !mark?.locked || mark.pulledSeq !== null || !locks) return raw;
  return locks.request(key, { ifAvailable: true }, (lock) => {
    if (!lock || storage.getItem(key) !== raw) return null;
    const interrupted = JSON.stringify({
      ...JSON.parse(raw),
      interrupted: true,
    });
    storage.setItem(key, interrupted);
    return interrupted;
  });
}

/** A zero outbox is conclusive only once the keep has finished. */
export function requireKept(pocketId: Id): void {
  const raw = localStorage.getItem(turnedOffKey(pocketId));
  if (raw !== null && parseTurnedOffHere(raw)?.kept !== true)
    throw new Error("sync-mode: keep not yet verified");
}

/**
 * The keep a turn-off from here left undone (the tab closed, the leader
 * changed hands, the store failed): run again once the Pocket is off here
 * or this browser is stopped, never lost. Its position: the server's answer
 * if it came, else what `GET me` says the same home pulled (it pulls no
 * more with sync off), else 0 (every change this browser pushed).
 */
export function pendingKeep(
  mark: TurnedOffHere | null,
  me: MeResponse,
): { pulledSeq: number } | null {
  if (!mark || mark.kept) return null;
  const self = me.devices.find((d) => d.id === me.deviceId);
  if (me.pocket.syncMode !== "local" && !self?.stoppedAt) return null;
  if (mark.pulledSeq !== null) return { pulledSeq: mark.pulledSeq };
  const home = me.pocket.homeDevice;
  return {
    pulledSeq: home?.id === mark.homeId ? (home.pulledSeq ?? 0) : 0,
  };
}

/** Reconcile only the request seen at the start of this keep. */
export async function recoverTurnOff(
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">,
  me: MeResponse,
  beforeRead: string | null,
  keepOwnUnsent: (home: { pulledSeq: number }) => Promise<number>,
): Promise<void> {
  const key = turnedOffKey(me.pocket.id);
  const raw = storage.getItem(key);
  const mark = parseTurnedOffHere(raw);
  if (!mark || mark.kept) return;
  const keep = pendingKeep(mark, me);
  if (!keep) {
    // A new read confirmed this browser is still syncing normally. A read
    // racing the POST cannot clear the mark, nor can a different Pocket.
    if (
      mark.interrupted &&
      beforeRead === raw &&
      me.devices.some(
        (device) => device.id === me.deviceId && !device.stoppedAt,
      ) &&
      storage.getItem(key) === raw
    )
      storage.removeItem(key);
    return;
  }
  await keepOwnUnsent(keep);
  if (storage.getItem(key) === raw)
    writeTurnedOffHere(storage, me.pocket.id, { ...mark, ...keep, kept: true });
}

/**
 * Step 3's _Désactiver_ from a browser, which is never the home (design
 * §8.3, Review Focus 4): nothing is pushed just to be deleted. `POST
 * pocket/sync-mode {local, phone}` (the server checks the phone is caught
 * up, deletes its copy, and refuses every push after), then this browser's
 * own changes the relay took past what the phone had pulled
 * (`HomeDevice.pulledSeq`) go back among the unsent ones: the data-home
 * screen lists them with their export, and only SUPPRIMER deletes them.
 * `mark` follows each step (`TurnedOffHere`). Resolves with how many wait,
 * or null when the keep failed after the server said yes (sync is off: the
 * gate runs the keep again from the mark, `pendingKeep`).
 */
export async function turnOffFromBrowser(deps: {
  api: Pick<ApiClient, "pocketSyncMode">;
  phone: Pick<Device, "id" | "label">;
  /** What shows the relay this browser holds the Pocket's key (`heldKey`). */
  proof?: string;
  keepOwnUnsent(home: { pulledSeq: number }): Promise<number>;
  mark(mark: TurnedOffHere | null): void;
}): Promise<number | null> {
  const base = { homeId: deps.phone.id, homeLabel: deps.phone.label };
  deps.mark({ ...base, pulledSeq: null, kept: false });
  let pulledSeq: number;
  try {
    const info = await deps.api.pocketSyncMode({
      body: {
        mode: "local",
        homeDeviceId: deps.phone.id,
        proof: deps.proof,
      },
    });
    pulledSeq = info?.homeDevice?.pulledSeq ?? 0;
  } catch (error) {
    // A dropped request, gateway failure or unreadable success body can
    // follow a commit. Only an explicit refusal undoes the provisional mark.
    if (
      error instanceof ApiError &&
      error.status >= 400 &&
      error.status < 500 &&
      error.status !== 408
    )
      deps.mark(null);
    else
      deps.mark({ ...base, pulledSeq: null, kept: false, interrupted: true });
    throw error;
  }
  deps.mark({ ...base, pulledSeq, kept: false });
  let kept: number;
  try {
    kept = await deps.keepOwnUnsent({ pulledSeq });
  } catch {
    return null;
  }
  deps.mark({ ...base, pulledSeq, kept: true });
  return kept;
}

/** Step 3's note for a refusal that names the phone, or null for the generic one. */
export function turnOffNote(error: unknown, label: string): string | null {
  if (error instanceof ApiError && error.code === "home_not_caught_up") {
    return homeNotCaughtUpMessage(label);
  }
  return null;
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
  installApp: "Installer l’appli Android",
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
  // Step 1: a phone that hasn't pulled the newest change (proposed, wave LD fixes).
  notCaughtUpMeta: `Pas à jour${S}: ouvre Pocket sur ce téléphone.`,
  // The stopped browser, sync back on (proposed, wave LD fixes).
  stoppedTitle: "La synchronisation est de nouveau activée.",
  stoppedBody:
    "Ce navigateur n’a qu’une ancienne copie de ton budget. Ajoute-le de nouveau pour retrouver tes données.",
  addThisBrowser: "Ajouter ce navigateur",
  // It asks before the old copy goes (proposed, security round).
  addTitle: `Ajouter ce navigateur${N}?`,
  addBody:
    "L’ancienne copie de ton budget sera effacée d’ici. Tu l’ajouteras ensuite avec ton téléphone ou tes 12 mots.",
  add: "Ajouter",
  // Step 2, the words aren't on this browser (proposed, security round).
  typeWords: "Tape tes 12 mots pour enregistrer la sauvegarde.",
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
export const stillOff = (label: string | null): string =>
  label
    ? `La synchronisation est toujours désactivée sur ${label}.`
    : "La synchronisation est toujours désactivée.";

/**
 * The data-home screen's body; `seen` is the spoken meta (_vu il y a 2
 * jours_). `label` null: the phone that kept the budget was removed.
 */
export const dataHomeBody = (label: string | null, seen: string): string =>
  label === null
    ? "La synchronisation est désactivée, et le téléphone qui gardait ton budget n’est plus dans ton Pocket."
    : `Tes données sont sur ${label ? `ton téléphone ${label}${seen ? ` (${seen})` : ""}` : "ton autre téléphone"}. La synchronisation y est désactivée\u00a0: cet appareil ne peut pas les voir.`;

/**
 * The card for changes this device couldn't send; the singular follows its
 * plural. `label`: the phone sync was turned off on, null once sync is back
 * on (nothing names it then): the count alone.
 */
export function unsentCard(n: number, label: string | null): string {
  const what = `${n} ${plural(n, "modification")} ${plural(n, "n’a", "n’ont")} pas pu être ${plural(n, "envoyée")}`;
  if (label === null) return `${what}.`;
  return `${what}${S}: la synchronisation a été désactivée sur ${label}.`;
}

/**
 * The card after turning sync off from this browser (proposed, wave LD
 * fixes): the phone may already hold them, so it says only that.
 */
export function unsentMayMiss(n: number, label: string): string {
  return `${n} ${plural(n, "modification")} ${plural(n, "n’a", "n’ont")} peut-être pas atteint ${label}.`;
}

/** _Supprimer ces 3 modifications ?_ */
export function unsentDeleteTitle(n: number): string {
  return `Supprimer ${plural(n, "cette modification", `ces ${n} modifications`)}${N}?`;
}

/** The typed word that deletes changes that exist nowhere else. */
export const DELETE_WORD = "SUPPRIMER";

export function deleteConfirmed(typed: string): boolean {
  return typed.trim() === DELETE_WORD;
}
