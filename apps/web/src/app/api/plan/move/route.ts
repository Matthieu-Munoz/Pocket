import { apiRoutes } from "@pocket/shared";
import { json, parseJson, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { moveMoneyService } from "@/server/services/move";
import { serverToday } from "@/server/today";

const { planMove } = apiRoutes;

/** _Prendre sur une autre ligne_: the month's overrides, with what they were before (undo). */
export const POST = serviceRoute(async (request) => {
  const body = await parseJson(request, planMove.request);
  const today = serverToday();
  return json(await moveMoneyService(getDb(), body, today), planMove.response);
});
