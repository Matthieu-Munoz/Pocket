import { apiRoutes } from "@pocket/shared";
import { idParam, json, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { archivePot } from "@/server/services/pots";

export const POST = serviceRoute(
  async (_request, _session, ctx: RouteContext<"/api/pots/[id]/archive">) => {
    const id = idParam((await ctx.params).id);
    return json(await archivePot(getDb(), id), apiRoutes.potsArchive.response);
  },
);
