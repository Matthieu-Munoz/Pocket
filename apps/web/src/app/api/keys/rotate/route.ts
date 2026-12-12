import { apiRoutes } from "@pocket/shared";
import { json, parseJson } from "@/server/api";
import { getDb } from "@/server/db";
import { rotateKey } from "@/server/keys/keys";
import { deviceRoute } from "@/server/relay/http";

const { keysRotate } = apiRoutes;

export const POST = deviceRoute(async (request, viewer) => {
  const input = await parseJson(request, keysRotate.request);
  return json(await rotateKey(getDb(), viewer, input), keysRotate.response);
});
