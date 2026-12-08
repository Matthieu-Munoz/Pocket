import { apiRoutes } from "@pocket/shared";
import { json, parseJson, parseQuery, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { createPot, listPots } from "@/server/services/pots";

const { potsList, potsCreate } = apiRoutes;

export const GET = serviceRoute(async (request) => {
  const query = await parseQuery(request, potsList.query);
  const pots = await listPots(getDb(), query);
  return json({ pots }, potsList.response);
});

export const POST = serviceRoute(async (request) => {
  const body = await parseJson(request, potsCreate.request);
  return json(await createPot(getDb(), body), potsCreate.response, 201);
});
