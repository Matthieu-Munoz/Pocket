import { apiRoutes } from "@pocket/shared";
import { json, parseJson, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { skipDue } from "@/server/services/due";
import { serverToday } from "@/server/today";

const { dueSkip } = apiRoutes;

/** _Pas ce mois-ci_: the month's override set to 0, with the amount before. */
export const POST = serviceRoute(async (request) => {
  const body = await parseJson(request, dueSkip.request);
  const today = serverToday();
  return json(await skipDue(getDb(), body, { today }), dueSkip.response);
});
