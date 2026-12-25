// The quick-add shortcut's deep link (patterns § Quick-add shortcut, R25):
// `pocket://ajouter` opens the `/add` route. Read by `+native-intent.tsx`
// and by the splash (which it skips, to keep the keypad's 1.5 s budget).

import { onBudgetRemoved } from "@/data/signed-out";

/** The path the shortcut opens. */
export const ADD_LINK_PATH = "ajouter";

/** What Add keeps of a shared text, whoever made the link (`plugins/incoming-intents` cuts at the same). */
export const SHARED_TEXT_MAX = 1000;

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
 * comes back as it was (AN-39). `?type=` opens it on that type, `?pot=` on
 * that pot, `?texte=` with a shared text.
 */
export function addIntentPath(path: string): string {
  if (!isAddLink(path)) return path;
  if (holds?.()) return "";
  const pot = param(path, "pot");
  if (pot && ID.test(pot)) return `/add?pot=${pot}`;
  const text = param(path, "texte")?.slice(0, SHARED_TEXT_MAX);
  if (text) {
    // Never the text itself: it would stay in the navigation state.
    shared = { id: String(++shares), text };
    return `/add?share=${shared.id}&via=${SHORTCUT_VIA}`;
  }
  const type = param(path, "type");
  return type && LINK_TYPES.has(type)
    ? `/add?type=${type}&via=${SHORTCUT_VIA}`
    : `/add?via=${SHORTCUT_VIA}`;
}

/** Add's other types, from the launcher's _Revenu_ and _Virement_ (LG-37). */
const LINK_TYPES = new Set(["income", "transfer"]);

/**
 * The last text shared to Pocket (`pocket://ajouter?texte=…`, made by
 * `plugins/incoming-intents`), until its Add takes it: in memory only.
 */
let shared: { id: string; text: string } | null = null;
let shares = 0;
onBudgetRemoved(() => {
  shared = null;
});

/** The text `/add?share=<id>` opens with, once. */
export function takeShared(id: string): string | null {
  if (shared?.id !== id) return null;
  const { text } = shared;
  shared = null;
  return text;
}

/** A client id (UUID): nothing else is passed on from a link. */
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One value of the link's query, decoded; null when it isn't there. */
function param(url: string, name: string): string | null {
  const query = url.split("?")[1]?.split("#")[0] ?? "";
  for (const pair of query.split("&")) {
    const [key, value = ""] = pair.split("=");
    if (key !== name) continue;
    try {
      return decodeURIComponent(value.replaceAll("+", " "));
    } catch {
      return null;
    }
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
