import type { Id } from "@pocket/shared";

/**
 * Saves a new row under an id the client chose once (when its sheet or editor
 * opened). A fresh list decides: the server already holds the id (an earlier
 * press whose response was lost) → patch it with the values as they are now;
 * otherwise → create it with that id. Pressing _Enregistrer_ again after a
 * failure so never makes a second copy, and never drops an edit made between
 * the two presses.
 */
export async function createOrPatch<T>(op: {
  id: Id;
  list: () => Promise<readonly { id: Id }[]>;
  create: () => Promise<T>;
  patch: () => Promise<T>;
}): Promise<T> {
  const rows = await op.list();
  return rows.some((row) => row.id === op.id) ? op.patch() : op.create();
}
