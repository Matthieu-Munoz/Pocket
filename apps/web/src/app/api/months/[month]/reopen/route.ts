import { apiRoutes } from "@pocket/shared";
import { json, monthParam, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { reopenMonth } from "@/server/services/close";
import { serverToday } from "@/server/today";

/** Reopens the latest closed month; a month already reopened answers its close. */
export const POST = serviceRoute(
  async (_request, ctx: RouteContext<"/api/months/[month]/reopen">) => {
    const month = monthParam((await ctx.params).month);
    return json(
      await reopenMonth(getDb(), month, serverToday()),
      apiRoutes.reopenMonth.response,
    );
  },
);
