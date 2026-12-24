// Add's address on the web: what it opens on, in the fragment. Pure.
import { type AddStart, addPath } from "@pocket/shared";

/** `addPath` (shared), whose query names a line, an account or a purchase. */
export const addHref = (start: AddStart = {}): string =>
  addPath(start).replace("?", "#");
