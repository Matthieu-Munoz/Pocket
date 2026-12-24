// What the gate and the wipe read of the sync mode, on every page: which
// screen this browser shows, and the mark of a sync turned off from here
// (`TurnedOffHere`). The rest (logic.ts) comes with the screens that use it.
import type { Id, MeResponse } from "@pocket/shared";

export type WebModeScreen = "normal" | "dataHome" | "stopped";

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

export function parseTurnedOffHere(raw: string | null): TurnedOffHere | null {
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

type MarkStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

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
