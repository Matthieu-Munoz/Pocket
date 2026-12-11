import { apiRoutes } from "@pocket/shared";
import { json, parseQuery, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { getGroupsReport } from "@/server/services/reports";
import { serverToday } from "@/server/today";

const { reportsGroups } = apiRoutes;

/** Report 2: one month's spending per group beside its plan, and hors plan. */
export const GET = serviceRoute(async (request) => {
  const query = await parseQuery(request, reportsGroups.query);
  return json(
    await getGroupsReport(getDb(), query, serverToday()),
    reportsGroups.response,
  );
});
