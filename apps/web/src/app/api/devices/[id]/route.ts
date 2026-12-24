import { apiRoutes } from "@pocket/shared";
import { idParam, json, parseJson } from "@/server/api";
import { getDb } from "@/server/db";
import { renameDevice, revokeDevice } from "@/server/devices/devices";
import { deviceRoute, pocketRoute } from "@/server/relay/http";

const { devicesUpdate, devicesRevoke } = apiRoutes;

export const PATCH = deviceRoute(
  async (request, viewer, ctx: RouteContext<"/api/devices/[id]">) => {
    const id = idParam((await ctx.params).id);
    const { label } = await parseJson(request, devicesUpdate.request);
    return json(
      await renameDevice(getDb(), viewer, id, label),
      devicesUpdate.response,
    );
  },
);

export const DELETE = pocketRoute(
  async (_request, viewer, ctx: RouteContext<"/api/devices/[id]">) => {
    const id = idParam((await ctx.params).id);
    await revokeDevice(getDb(), viewer, id);
    return json({ ok: true }, devicesRevoke.response);
  },
);
