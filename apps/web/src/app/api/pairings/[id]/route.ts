import { apiRoutes } from "@pocket/shared";
import { idParam, json, parseJson } from "@/server/api";
import { getDb } from "@/server/db";
import { approvePairing, pollPairing } from "@/server/pairing/pairing";
import { deviceRoute } from "@/server/relay/http";

const { pairingsApprove, pairingsPoll } = apiRoutes;

export const PUT = deviceRoute(
  async (request, viewer, ctx: RouteContext<"/api/pairings/[id]">) => {
    const id = idParam((await ctx.params).id);
    const { payload } = await parseJson(request, pairingsApprove.request);
    await approvePairing(getDb(), viewer, id, payload);
    return json({ ok: true }, pairingsApprove.response);
  },
);

export const GET = deviceRoute(
  async (_request, viewer, ctx: RouteContext<"/api/pairings/[id]">) => {
    const id = idParam((await ctx.params).id);
    return json(await pollPairing(getDb(), viewer, id), pairingsPoll.response);
  },
);
