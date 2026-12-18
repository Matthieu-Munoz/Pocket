// Abonnements and the line editor (subscriptions.md § Routes): Abonnements
// is a view of the Plan tab (`/plan?view=subscriptions`, with the dock;
// audit AP-18). The line editor is a root-stack route above the tabs, so its
// _Voir tous les abonnements_ dismisses the editor down to the tabs and
// shows Abonnements there (`router.dismissTo`), never a second set of tabs
// over the editor (RC26). Back on the page then goes to Plan's lines, as it
// does from Plan, and a row opens its editor again. Pure.

export const SUBSCRIPTIONS_ROUTE = {
  pathname: "/plan",
  params: { view: "subscriptions" },
} as const;
