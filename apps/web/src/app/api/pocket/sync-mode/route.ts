import { apiRoutes } from "@pocket/shared";
import { json, parseJson } from "@/server/api";
import { getDb } from "@/server/db";
import { setSyncMode } from "@/server/pocket/pocket";
import { deviceRoute } from "@/server/relay/http";

const { pocketSyncMode } = apiRoutes;

export const POST = deviceRoute(async (request, viewer) => {
  const body = await parseJson(request, pocketSyncMode.request);
  return json(
    await setSyncMode(getDb(), viewer, body),
    pocketSyncMode.response,
  );
});
