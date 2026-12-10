import { apiRoutes } from "@pocket/shared";
import { json, parseQuery, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { getAhead } from "@/server/services/ahead";
import { serverToday } from "@/server/today";

const { ahead } = apiRoutes;

/** Les mois à venir: margins, pots and loans projected from the plan, with their chips. */
export const GET = serviceRoute(async (request) => {
  const query = await parseQuery(request, ahead.query);
  return json(await getAhead(getDb(), query, serverToday()), ahead.response);
});
