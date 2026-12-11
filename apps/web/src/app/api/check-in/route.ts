import { apiRoutes } from "@pocket/shared";
import { json, parseQuery, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { getCheckIn } from "@/server/services/checkin";
import { serverToday } from "@/server/today";

const { checkIn } = apiRoutes;

/** _Le point de la semaine_: the review of the week holding `?week=` (default: this week). */
export const GET = serviceRoute(async (request) => {
  const query = await parseQuery(request, checkIn.query);
  const today = serverToday();
  return json(await getCheckIn(getDb(), query, { today }), checkIn.response);
});
