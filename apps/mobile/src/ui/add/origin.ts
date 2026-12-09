// Where Add was opened from (patterns § After saving): from Home (or the
// launcher shortcut, which lands on Home, warm start or cold) the number
// settles and there is no snackbar; from anywhere else _Dépense
// enregistrée_ with _Annuler_.

/** The part of a navigation state this reads (React Navigation's shape). */
export type NavState = {
  index: number;
  routes: readonly { name: string; state?: NavState }[];
};

export function addOrigin(
  root: NavState | undefined,
  opts: { shortcut?: boolean } = {},
): "home" | "other" {
  // The shortcut always lands on Home, warm start or cold (add.md § Entry points).
  if (opts.shortcut || !root) return "home";
  const below = root.routes[root.index - 1];
  if (!below) return "home";
  if (below.name !== "(tabs)") return "other";
  const tabs = below.state;
  const tab = tabs ? tabs.routes[tabs.index]?.name : "index";
  return tab === "index" ? "home" : "other";
}

/**
 * How Add leaves: back where it came from; from the launcher shortcut, to
 * Home (`dismissTo` over the tabs on a warm start, `replace` when nothing is
 * under Add on a cold one).
 */
export function addExit(i: {
  shortcut: boolean;
  canGoBack: boolean;
}): "back" | "dismissToHome" | "replaceHome" {
  if (!i.canGoBack) return "replaceHome";
  return i.shortcut ? "dismissToHome" : "back";
}
