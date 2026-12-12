import { apiRoutes } from "@pocket/shared";
import { json, parseJson } from "@/server/api";
import { getDb } from "@/server/db";
import { getEnvelope, putEnvelope } from "@/server/keys/keys";
import { deviceRoute } from "@/server/relay/http";

const { keysEnvelopeGet, keysEnvelopePut } = apiRoutes;

export const GET = deviceRoute(async (_request, viewer) =>
  json(
    { envelope: await getEnvelope(getDb(), viewer) },
    keysEnvelopeGet.response,
  ),
);

export const PUT = deviceRoute(async (request, viewer) => {
  const input = await parseJson(request, keysEnvelopePut.request);
  return json(
    await putEnvelope(getDb(), viewer, input),
    keysEnvelopePut.response,
  );
});
