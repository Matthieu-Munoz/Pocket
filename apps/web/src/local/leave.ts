// Signing out and deleting the account on the web (design §8.5): the
// session ends on the server, then this browser's copy of the budget goes
// (its store and its key). With sync on, the budget stays encrypted on the
// server and the other devices; changes still in the outbox are on neither,
// so they never go without the typed _SUPPRIMER_.
import { isPocketAnswer } from "@/lib/pocket-answer";

/** What would go isn't what the person confirmed: asked again, nothing moved. */
export class StakesMovedError extends Error {
  constructor() {
    super("leave: not what was confirmed");
    this.name = "StakesMovedError";
  }
}

const noHold = () => () => {};

/** How long signing out waits for its push before listing what is left. */
export const SIGN_OUT_PUSH_MS = 10_000;

/**
 * The unsent changes once sent first (design §8.5: "pushed first or
 * listed", as Android's `planSignOut`): counts; with some unsent and a
 * `push` (online), asks the leader tab to send them, then counts what is
 * left. A push that fails or takes over `timeoutMs` still ends in a count:
 * the dialog lists what stayed.
 */
export async function unsentAfterPush({
  count,
  push,
  timeoutMs = SIGN_OUT_PUSH_MS,
}: {
  count: () => Promise<number>;
  push?: () => Promise<unknown>;
  timeoutMs?: number;
}): Promise<number> {
  const unsent = await count();
  if (unsent === 0 || !push) return unsent;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    push().catch(() => undefined),
    new Promise((resolve) => {
      timer = setTimeout(resolve, timeoutMs);
    }),
  ]);
  clearTimeout(timer);
  return count();
}

/**
 * `agree`, then `logout`, then `wipe`.
 * - `agree` resolves with the last edit the person's confirmation covers. It
 *   fails when what would go isn't what they were shown
 *   (`StakesMovedError`, the dialog asks again) or can't be counted: nothing
 *   goes unchecked, and the session stays.
 * - A session already ended elsewhere (Pocket's own 401) is signed out too;
 *   after any other failure of `logout` (`askSignOut`: not even its answer
 *   lost) the copy stays and it is rethrown (the dialog says why).
 * - A wipe that fails is not a reason to stay signed in: `wipeFailed` has
 *   the sign-in page say so, and the next sign-in opens over what is left.
 *
 * `holdRedirect` (`holdSignInRedirect`) is taken first, so a sync whose 401
 * comes from this very sign-out doesn't leave for /connexion mid-wipe; it is
 * let go only when the browser stays signed in (the caller navigates).
 */
export async function signOutAndWipe({
  agree,
  logout,
  wipe,
  wipeFailed = () => {},
  holdRedirect = noHold,
}: {
  agree: () => Promise<number>;
  logout: (through: number) => Promise<unknown>;
  wipe: (through: number) => Promise<void>;
  wipeFailed?: () => void;
  holdRedirect?: () => () => void;
}): Promise<void> {
  const release = holdRedirect();
  let through: number;
  try {
    through = await agree();
    try {
      await logout(through);
    } catch (error) {
      if (!(isPocketAnswer(error) && error.status === 401)) throw error;
    }
  } catch (error) {
    release();
    throw error;
  }
  await wipe(through).catch(() => wipeFailed());
}

/**
 * `POST me/delete` under a held sign-in redirect: the deletion ends every
 * session, and a sync's 401 must not skip _Supprimer aussi les données de
 * ce navigateur ?_ (the person's choice) for /connexion. A refused deletion
 * lets the redirect go and is rethrown.
 */
export async function askAccountDeletion({
  remove,
  holdRedirect = noHold,
}: {
  remove: () => Promise<unknown>;
  holdRedirect?: () => () => void;
}): Promise<void> {
  const release = holdRedirect();
  try {
    await remove();
  } catch (error) {
    release();
    throw error;
  }
}
