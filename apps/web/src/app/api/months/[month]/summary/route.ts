import { apiRoutes } from "@pocket/shared";
import { json, monthParam, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { getMonthSummary } from "@/server/services/months";
import { serverToday } from "@/server/today";

/** The Home bundle for one budget month, with the check-in banner while it is due. */
export const GET = serviceRoute(
  async (_request, ctx: RouteContext<"/api/months/[month]/summary">) => {
    const month = monthParam((await ctx.params).month);
    const now = new Date();
    const today = serverToday(now);
    return json(
      await getMonthSummary(getDb(), month, today, { now }),
      apiRoutes.monthSummary.response,
    );
  },
);
