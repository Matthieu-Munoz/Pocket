import { apiRoutes } from "@pocket/shared";
import { json, parseJson, parseQuery, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { createLineOnce, listLines } from "@/server/services/lines";

const { linesList, linesCreate } = apiRoutes;

export const GET = serviceRoute(async (request) => {
  const query = await parseQuery(request, linesList.query);
  return json(await listLines(getDb(), query), linesList.response);
});

export const POST = serviceRoute(async (request) => {
  const body = await parseJson(request, linesCreate.request);
  // A retry with the same id answers the stored row (200), not a duplicate.
  const { row, created } = await createLineOnce(getDb(), body);
  return json(row, linesCreate.response, created ? 201 : 200);
});
