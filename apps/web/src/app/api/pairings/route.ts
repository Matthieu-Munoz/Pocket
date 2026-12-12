import { apiRoutes } from "@pocket/shared";
import { json } from "@/server/api";
import { getDb } from "@/server/db";
import { createPairing } from "@/server/pairing/pairing";
import { deviceRoute } from "@/server/relay/http";

export const POST = deviceRoute(async (_request, viewer) =>
  json(
    await createPairing(getDb(), viewer),
    apiRoutes.pairingsCreate.response,
    201,
  ),
);
