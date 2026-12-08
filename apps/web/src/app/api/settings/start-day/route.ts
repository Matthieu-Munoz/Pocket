import { apiRoutes, POCKET_TIME_ZONE, todayIn } from "@pocket/shared";
import { json, parseJson, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { setStartDay } from "@/server/services/settings";

const { settingsStartDay } = apiRoutes;

export const POST = serviceRoute(async (request) => {
  const { startDay } = await parseJson(request, settingsStartDay.request);
  const today = todayIn(POCKET_TIME_ZONE, new Date());
  const rules = await setStartDay(getDb(), startDay, today);
  return json({ rules }, settingsStartDay.response);
});
