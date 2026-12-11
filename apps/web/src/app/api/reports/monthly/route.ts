import { apiRoutes } from "@pocket/shared";
import { json, parseQuery, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { getMonthlyReport } from "@/server/services/reports";
import { serverToday } from "@/server/today";

const { reportsMonthly } = apiRoutes;

/** Report 1: Entrées, Dépenses, Épargné and Reste du mois per month. */
export const GET = serviceRoute(async (request) => {
  const query = await parseQuery(request, reportsMonthly.query);
  return json(
    await getMonthlyReport(getDb(), query, serverToday()),
    reportsMonthly.response,
  );
});
