// Rapports' place (reports.md § Entry points): a view of the Plan tab, so
// the dock keeps Plan selected and Back returns to Plan's lines.
import type { MonthKey } from "@pocket/shared";
import { router } from "expo-router";

export const REPORTS_ROUTE = {
  pathname: "/plan",
  params: { view: "reports" },
} as const;

/** Rapports on a month, from its close (HZ-76). */
export function openReports(month: MonthKey): void {
  router.navigate({
    ...REPORTS_ROUTE,
    params: { ...REPORTS_ROUTE.params, month },
  });
}
