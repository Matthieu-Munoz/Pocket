// Rapports' place (reports.md § Entry points): a view of the Plan tab, so
// the dock keeps Plan selected and Back returns to Plan's lines.
import type { MonthKey } from "@pocket/shared";
import { router } from "expo-router";

export const REPORTS_ROUTE = {
  pathname: "/plan",
  params: { view: "reports" },
} as const;

let asked = 0;

/**
 * Rapports on a month, from its close (HZ-76). `asked` tells two requests
 * for the same month apart: the tab keeps its parameters while another shows.
 */
export function openReports(month: MonthKey): void {
  asked += 1;
  router.navigate({
    ...REPORTS_ROUTE,
    params: { ...REPORTS_ROUTE.params, month, asked: String(asked) },
  });
}
