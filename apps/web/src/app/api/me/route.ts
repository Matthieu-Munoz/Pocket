import { apiRoutes } from "@pocket/shared";
import { json } from "@/server/api";
import { getDb } from "@/server/db";
import { me } from "@/server/pocket/pocket";
import { viewerRoute } from "@/server/relay/http";

export const GET = viewerRoute(async (_request, viewer) =>
  json(await me(getDb(), viewer), apiRoutes.me.response),
);
