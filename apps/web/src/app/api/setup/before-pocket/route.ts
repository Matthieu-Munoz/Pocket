import { apiRoutes } from "@pocket/shared";
import { json, parseJson, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { setBeforePocket } from "@/server/services/before-pocket";
import { serverToday } from "@/server/today";

const { setupBeforePocket } = apiRoutes;

export const POST = serviceRoute(async (request) => {
  const body = await parseJson(request, setupBeforePocket.request);
  const today = serverToday();
  return json(
    await setBeforePocket(getDb(), body, { today }),
    setupBeforePocket.response,
  );
});
