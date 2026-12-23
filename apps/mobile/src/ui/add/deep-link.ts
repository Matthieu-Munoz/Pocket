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

/** Whether the Add on screen holds something typed; null with none open. */
let holds: (() => boolean) | null = null;

/** Said by the Add on screen while it is there; returns its end. */
export function holdAdd(typed: () => boolean): () => void {
  holds = typed;
  return () => {
    if (holds === typed) holds = null;
  };
}

/**
 * `+native-intent`: the shortcut's link becomes `/add?via=shortcut`, so Add
 * opened over Activity or Plan on a warm start behaves like the cold start
 * (Home after saving, no snackbar); anything else is left as is. Over an
 * Add with something typed it goes nowhere (an empty address): that Add
 * comes back as it was (AN-39).
 */
export function addIntentPath(path: string): string {
  if (!isAddLink(path)) return path;
  const pot = potParam(path);
  if (pot) return `/add?pot=${pot}`;
  return holds?.() ? "" : `/add?via=${SHORTCUT_VIA}`;
}

/** A client id (UUID): nothing else is passed on from a link. */
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `pocket://ajouter?pot=<id>` (_Payer avec cette poche_): the pot's id. */
function potParam(url: string): string | null {
  const query = url.split("?")[1]?.split("#")[0] ?? "";
  for (const pair of query.split("&")) {
    const [key, value = ""] = pair.split("=");
    if (key === "pot" && ID.test(value)) return value;
  }
  return null;
}

/**
 * Add for an expense paid from a pot (_Payer avec cette poche_ on a pot's
 * detail): `router.push(addWithPot(pot.id))`.
 */
export function addWithPot(potId: string): {
  pathname: "/add";
  params: { pot: string };
} {
  return { pathname: "/add", params: { pot: potId } };
}
