import { apiRoutes, POCKET_TIME_ZONE, todayIn } from "@pocket/shared";
import { json, parseJson, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { setBeforePocket } from "@/server/services/before-pocket";

const { setupBeforePocket } = apiRoutes;

export const POST = serviceRoute(async (request) => {
  const body = await parseJson(request, setupBeforePocket.request);
  const today = todayIn(POCKET_TIME_ZONE, new Date());
  return json(
    await setBeforePocket(getDb(), body, { today }),
    setupBeforePocket.response,
  );
});
