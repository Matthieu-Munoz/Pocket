import { apiRoutes } from "@pocket/shared";
import { idParam, json, parseJson, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { patchAccount } from "@/server/services/accounts";

const { accountsPatch } = apiRoutes;

export const PATCH = serviceRoute(
  async (request, _session, ctx: RouteContext<"/api/accounts/[id]">) => {
    const id = idParam((await ctx.params).id);
    const patch = await parseJson(request, accountsPatch.request);
    return json(await patchAccount(getDb(), id, patch), accountsPatch.response);
  },
);
