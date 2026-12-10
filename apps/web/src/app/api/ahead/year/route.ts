import { apiRoutes } from "@pocket/shared";
import { json, parseQuery, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { getAheadYear } from "@/server/services/ahead";
import { serverToday } from "@/server/today";

const { aheadYear } = apiRoutes;

/** The year grid (web): one column per budget month, rows per group and line. */
export const GET = serviceRoute(async (request) => {
  const query = await parseQuery(request, aheadYear.query);
  return json(
    await getAheadYear(getDb(), query, serverToday()),
    aheadYear.response,
  );
});
