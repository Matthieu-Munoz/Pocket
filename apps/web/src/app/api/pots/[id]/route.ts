import { apiRoutes } from "@pocket/shared";
import { idParam, json, parseJson, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { patchPot } from "@/server/services/pots";

const { potsPatch } = apiRoutes;

export const PATCH = serviceRoute(
  async (request, _session, ctx: RouteContext<"/api/pots/[id]">) => {
    const id = idParam((await ctx.params).id);
    const patch = await parseJson(request, potsPatch.request);
    return json(await patchPot(getDb(), id, patch), potsPatch.response);
  },
);
