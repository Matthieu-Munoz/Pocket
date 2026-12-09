import { apiRoutes } from "@pocket/shared";
import { json, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { listMonths } from "@/server/services/months";
import { serverToday } from "@/server/today";

/** The budget months from the first one to 12 after today's, with dates and status. */
export const GET = serviceRoute(async () => {
  const today = serverToday();
  return json(await listMonths(getDb(), today), apiRoutes.monthsList.response);
});
