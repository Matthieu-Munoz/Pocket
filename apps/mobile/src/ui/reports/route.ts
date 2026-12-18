// Rapports' place (reports.md § Entry points): a view of the Plan tab, so
// the dock keeps Plan selected and Back returns to Plan's lines.
export const REPORTS_ROUTE = {
  pathname: "/plan",
  params: { view: "reports" },
} as const;
