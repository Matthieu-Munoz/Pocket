import { apiRoutes } from "@pocket/shared";
import { idParam, json, parseJson, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { deleteGroup, patchGroup } from "@/server/services/groups";

const { groupsPatch, groupsDelete } = apiRoutes;

export const PATCH = serviceRoute(
  async (request, _session, ctx: RouteContext<"/api/groups/[id]">) => {
    const id = idParam((await ctx.params).id);
    const patch = await parseJson(request, groupsPatch.request);
    return json(await patchGroup(getDb(), id, patch), groupsPatch.response);
  },
);

export const DELETE = serviceRoute(
  async (_request, _session, ctx: RouteContext<"/api/groups/[id]">) => {
    const id = idParam((await ctx.params).id);
    await deleteGroup(getDb(), id);
    return json({ ok: true }, groupsDelete.response);
  },
);
