import { apiRoutes } from "@pocket/shared";
import { json, parseJson, parseQuery, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { createPotOnce, listPots } from "@/server/services/pots";

const { potsList, potsCreate } = apiRoutes;

export const GET = serviceRoute(async (request) => {
  const query = await parseQuery(request, potsList.query);
  const pots = await listPots(getDb(), query);
  return json({ pots }, potsList.response);
});

export const POST = serviceRoute(async (request) => {
  const body = await parseJson(request, potsCreate.request);
  // A retry with the same id answers the stored row (200), not a duplicate.
  const { row, created } = await createPotOnce(getDb(), body);
  return json(row, potsCreate.response, created ? 201 : 200);
});
