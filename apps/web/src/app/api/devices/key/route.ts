import { apiRoutes } from "@pocket/shared";
import { json, parseJson } from "@/server/api";
import { getDb } from "@/server/db";
import { showDeviceKey } from "@/server/keys/keys";
import { deviceRoute } from "@/server/relay/http";

const { devicesKey } = apiRoutes;

export const POST = deviceRoute(async (request, viewer) => {
  const body = await parseJson(request, devicesKey.request);
  return json(await showDeviceKey(getDb(), viewer, body), devicesKey.response);
});
