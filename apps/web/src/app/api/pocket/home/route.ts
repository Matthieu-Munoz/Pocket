import { apiRoutes } from "@pocket/shared";
import { json } from "@/server/api";
import { getDb } from "@/server/db";
import { makeHome } from "@/server/pocket/pocket";
import { deviceRoute } from "@/server/relay/http";

export const POST = deviceRoute(async (_request, viewer) =>
  json(await makeHome(getDb(), viewer), apiRoutes.pocketHome.response),
);
