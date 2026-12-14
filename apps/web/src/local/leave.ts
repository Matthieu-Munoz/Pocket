// Signing out on the web (design §8.5): the session ends on the server,
// then this browser's copy of the budget goes (its store and its key). With
// sync on, the budget stays encrypted on the server and the other devices.
import { ApiError } from "@pocket/shared";

/**
 * `logout` then `wipe`. A session already ended elsewhere (401) is signed
 * out too. Any other failure keeps the copy and is rethrown (the dialog says
 * why). A wipe that fails is not a reason to stay signed in: the next
 * sign-in on this browser opens over what is left.
 */
export async function signOutAndWipe({
  logout,
  wipe,
}: {
  logout: () => Promise<unknown>;
  wipe: () => Promise<void>;
}): Promise<void> {
  try {
    await logout();
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 401)) throw error;
  }
  await wipe().catch(() => undefined);
}
