// Where Add was opened from (patterns § After saving): from Home (or the
// launcher shortcut, which lands on Home) the number settles and there is no
// snackbar; from anywhere else _Dépense enregistrée_ with _Annuler_.

/** The part of a navigation state this reads (React Navigation's shape). */
export type NavState = {
  index: number;
  routes: readonly { name: string; state?: NavState }[];
};

export function addOrigin(root: NavState | undefined): "home" | "other" {
  if (!root) return "home";
  const below = root.routes[root.index - 1];
  if (!below) return "home";
  if (below.name !== "(tabs)") return "other";
  const tabs = below.state;
  const tab = tabs ? tabs.routes[tabs.index]?.name : "index";
  return tab === "index" ? "home" : "other";
}
