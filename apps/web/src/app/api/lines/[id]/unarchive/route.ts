import { apiRoutes } from "@pocket/shared";
import { idParam, json, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { unarchiveLine } from "@/server/services/lines";

export const POST = serviceRoute(
  async (
    _request,
    _session,
    ctx: RouteContext<"/api/lines/[id]/unarchive">,
  ) => {
    const id = idParam((await ctx.params).id);
    return json(
      await unarchiveLine(getDb(), id),
      apiRoutes.linesUnarchive.response,
    );
  },
);
