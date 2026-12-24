import { apiRoutes } from "@pocket/shared";
import { json, parseJson } from "@/server/api";
import { getDb } from "@/server/db";
import { makeHome } from "@/server/pocket/pocket";
import { deviceRoute } from "@/server/relay/http";

const { pocketHome } = apiRoutes;

export const POST = deviceRoute(async (request, viewer) => {
  const body = await parseJson(request, pocketHome.request);
  return json(await makeHome(getDb(), viewer, body), pocketHome.response);
});
