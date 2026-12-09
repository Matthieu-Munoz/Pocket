import { apiRoutes } from "@pocket/shared";
import { json, parseJson, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { setStartDay } from "@/server/services/settings";
import { serverToday } from "@/server/today";

const { settingsStartDay } = apiRoutes;

export const POST = serviceRoute(async (request) => {
  const { startDay } = await parseJson(request, settingsStartDay.request);
  const today = serverToday();
  const rules = await setStartDay(getDb(), startDay, today);
  return json({ rules }, settingsStartDay.response);
});
