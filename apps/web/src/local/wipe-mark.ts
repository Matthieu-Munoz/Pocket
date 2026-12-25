// The way out of this browser, as every page has it: the mark of a wipe under
// way, and the wipe itself (wipe.ts) fetched once the page has loaded. The
// mark is written first, so a tab closed at any point after it, or one that
// can't fetch the rest, leaves the wipe to the next page.
import type { Id } from "@pocket/shared";

const WIPING = "pocket.wiping";
export type Wiping = {
  pocketId: Id;
  through?: number;
  confirmed: boolean;
  /**
   * The sign-out was asked for and isn't known to be done. `seen`: the
   * outbox's revision then (null no store, -1 unknown), so an edit since is
   * known; `at`: when the session was last known to answer, ms.
   */
  asked?: { seen: number | null; at: number };
};

let loading: Promise<typeof import("./wipe")> | null = null;
/** The wipe's code; asked for again when it couldn't come. */
export function loadWipe(): Promise<typeof import("./wipe")> {
  loading ??= import("./wipe").catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}

export function browserItems(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function wiping(): Wiping | null {
  try {
    const mark = JSON.parse(browserItems()?.getItem(WIPING) ?? "null");
    return typeof mark?.pocketId === "string" ? mark : null;
  } catch {
    return null;
  }
}

export function note(mark: Wiping): void {
  try {
    localStorage.setItem(WIPING, JSON.stringify(mark));
  } catch {
    // Storage refused: this tab does it alone.
  }
}

export const unmark = () => browserItems()?.removeItem(WIPING);

/** Held by the tab asking for the sign-out, from its mark to its outcome; a closed tab's is free. */
export const leavingLock = (pocketId: Id) => `pocket-leaving-${pocketId}`;

/** `run` once no tab is asking for that sign-out any more; false, nothing run, while one is. */
export async function onceAsked(
  pocketId: Id,
  run: () => void = () => {},
): Promise<boolean> {
  const locks = globalThis.navigator?.locks;
  if (!locks) return (run(), true);
  return locks.request(
    leavingLock(pocketId),
    { ifAvailable: true },
    (lock) => lock !== null && (run(), true),
  );
}

/**
 * The budget is in use: a call of its session answered, a sign-in went
 * through. A sign-out asked for before that, whose end nobody saw, no longer
 * empties this browser. No `pocketId`: whichever it is. (An edit alone keeps
 * the mark: the budget stays, and the sign-in page says so.)
 */
export async function budgetUsed(pocketId?: Id): Promise<void> {
  const mark = wiping();
  if (!mark?.asked || (pocketId ?? mark.pocketId) !== mark.pocketId) return;
  await onceAsked(mark.pocketId, () => {
    if (wiping()?.asked) unmark();
  });
}

/**
 * `wipeBrowserStore`, noted from now until it ends: called in the turn the
 * server confirmed the sign-out in. One that fails is said by the caller, and
 * not tried again by itself.
 */
export async function wipeNoted(
  mark: Wiping,
  before: () => Promise<void>,
): Promise<void> {
  note(mark);
  return (await loadWipe()).wipeMarked(mark, before);
}

const AGAIN_MS = 5_000;

/**
 * The wipe a closed tab left, done now, before any store opens; null when
 * there is none. While its code can't come, it is asked for again and no
 * store opens.
 */
export function finishWipe(): Promise<void> | null {
  const left = wiping();
  if (!left) return null;
  const finish = (): Promise<void> =>
    loadWipe().then(
      (m) => m.finishMarked(left.pocketId),
      () => new Promise((r) => setTimeout(r, AGAIN_MS)).then(finish),
    );
  return finish();
}
