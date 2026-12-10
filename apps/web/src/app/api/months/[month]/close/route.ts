import { apiRoutes } from "@pocket/shared";
import { json, monthParam, parseJson, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { closeMonth, getClosePreview } from "@/server/services/close";
import { serverToday } from "@/server/today";

const { closePreview, closeMonth: closeRoute } = apiRoutes;

/** The close's preview: the snapshot it would store, the due items to resolve, the month to close first. */
export const GET = serviceRoute(
  async (_request, ctx: RouteContext<"/api/months/[month]/close">) => {
    const month = monthParam((await ctx.params).month);
    return json(
      await getClosePreview(getDb(), month, serverToday()),
      closePreview.response,
    );
  },
);

/** Closes the month; a month already closed answers its close (200 both ways). */
export const POST = serviceRoute(
  async (request, ctx: RouteContext<"/api/months/[month]/close">) => {
    const month = monthParam((await ctx.params).month);
    const body = await parseJson(request, closeRoute.request);
    return json(
      await closeMonth(getDb(), month, body, serverToday()),
      closeRoute.response,
    );
  },
);
