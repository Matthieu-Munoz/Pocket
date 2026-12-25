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
  /** The sign-out was asked for and isn't known to be done: this browser's device then, null unknown. */
  asked?: Id | null;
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
