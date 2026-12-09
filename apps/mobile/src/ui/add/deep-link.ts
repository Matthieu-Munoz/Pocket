// The quick-add shortcut's deep link (patterns § Quick-add shortcut, R25):
// `pocket://ajouter` opens the `/add` route. Read by `+native-intent.tsx`
// and by the splash (which it skips, to keep the keypad's 1.5 s budget).

/** The path the shortcut opens. */
export const ADD_LINK_PATH = "ajouter";

/** The first path segment: `pocket://ajouter` and `pocket:///ajouter?x` → `ajouter`. */
function firstSegment(url: string): string {
  const rest = url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "");
  return (rest.split(/[?#]/)[0] ?? "").replace(/^\/+/, "").split("/")[0] ?? "";
}

export function isAddLink(url: string | null): boolean {
  return url !== null && firstSegment(url).toLowerCase() === ADD_LINK_PATH;
}

/** The `via` parameter the shortcut's `/add` carries. */
export const SHORTCUT_VIA = "shortcut";

/**
 * `+native-intent`: the shortcut's link becomes `/add?via=shortcut`, so Add
 * opened over Activity or Plan on a warm start behaves like the cold start
 * (Home after saving, no snackbar); anything else is left as is.
 */
export function addIntentPath(path: string): string {
  return isAddLink(path) ? `/add?via=${SHORTCUT_VIA}` : path;
}
