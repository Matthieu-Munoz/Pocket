import { apiRoutes } from "@pocket/shared";
import { idParam, json, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { archiveLine } from "@/server/services/lines";

export const POST = serviceRoute(
  async (_request, _session, ctx: RouteContext<"/api/lines/[id]/archive">) => {
    const id = idParam((await ctx.params).id);
    return json(
      await archiveLine(getDb(), id),
      apiRoutes.linesArchive.response,
    );
  },
);
