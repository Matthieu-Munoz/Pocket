import { apiRoutes } from "@pocket/shared";
import { idParam, json, parseJson, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { putTransferDone } from "@/server/services/transfers";
import { serverToday } from "@/server/today";

const { transfersDone } = apiRoutes;

/** _C’est fait_: 201 when this call wrote the transfer, 200 with the stored pair after. */
export const POST = serviceRoute(
  async (request, ctx: RouteContext<"/api/transfers/pending/[id]/done">) => {
    const id = idParam((await ctx.params).id);
    const body = await parseJson(request, transfersDone.request);
    const today = serverToday();
    const { response, created } = await putTransferDone(getDb(), id, body, {
      today,
    });
    return json(response, transfersDone.response, created ? 201 : 200);
  },
);
