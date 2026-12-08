import { apiRoutes } from "@pocket/shared";
import { idParam, json, parseJson, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { deleteLine, patchLine } from "@/server/services/lines";

const { linesPatch, linesDelete } = apiRoutes;

export const PATCH = serviceRoute(
  async (request, _session, ctx: RouteContext<"/api/lines/[id]">) => {
    const id = idParam((await ctx.params).id);
    const patch = await parseJson(request, linesPatch.request);
    return json(await patchLine(getDb(), id, patch), linesPatch.response);
  },
);

export const DELETE = serviceRoute(
  async (_request, _session, ctx: RouteContext<"/api/lines/[id]">) => {
    const id = idParam((await ctx.params).id);
    await deleteLine(getDb(), id);
    return json({ ok: true }, linesDelete.response);
  },
);
