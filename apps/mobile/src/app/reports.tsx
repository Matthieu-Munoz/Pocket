// Rapports is a view of the Plan tab (`/plan?view=reports`, with the dock;
// D14.2, reports.md § Entry points). This route keeps `/reports` working as
// a link: it hands over to the tab view.
import { Redirect } from "expo-router";
import { REPORTS_ROUTE } from "@/ui/reports/route";

export default function ReportsRoute() {
  return <Redirect href={REPORTS_ROUTE} />;
}
