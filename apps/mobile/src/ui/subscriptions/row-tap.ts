// Abonnements and the line editor that opened it (subscriptions.md § Routes):
// the editor's _Voir tous les abonnements_ names its line (`from`), so that
// line's row goes back to the editor already open instead of stacking a
// second one; any other row pushes its editor. Pure.

export function subscriptionsRoute(
  fromLineId: string | null,
):
  | { pathname: "/subscriptions" }
  | { pathname: "/subscriptions"; params: { from: string } } {
  return fromLineId
    ? { pathname: "/subscriptions", params: { from: fromLineId } }
    : { pathname: "/subscriptions" };
}

export type RowTap = { kind: "back" } | { kind: "push"; id: string };

export function subscriptionRowTap(args: {
  lineId: string;
  /** The line whose editor pushed the page, if any. */
  from: string | undefined;
  canGoBack: boolean;
}): RowTap {
  return args.from === args.lineId && args.canGoBack
    ? { kind: "back" }
    : { kind: "push", id: args.lineId };
}
