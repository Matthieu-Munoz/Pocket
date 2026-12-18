// Abonnements and the line editor that opened it (subscriptions.md § Routes):
// Abonnements is a view of the Plan tab (`/plan?view=subscriptions`, with
// the dock; audit AP-18). The editor's _Voir tous les abonnements_ names its
// line (`from`), so that line's row goes back to the editor when it is still
// below instead of stacking a second one; any other row pushes its editor.
// Pure.

export function subscriptionsRoute(
  fromLineId: string | null,
):
  | { pathname: "/plan"; params: { view: "subscriptions" } }
  | { pathname: "/plan"; params: { view: "subscriptions"; from: string } } {
  return fromLineId
    ? { pathname: "/plan", params: { view: "subscriptions", from: fromLineId } }
    : { pathname: "/plan", params: { view: "subscriptions" } };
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
