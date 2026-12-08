import { apiRoutes } from "@pocket/shared";
import { json, parseJson, parseQuery, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { createLine, listLines } from "@/server/services/lines";

const { linesList, linesCreate } = apiRoutes;

export const GET = serviceRoute(async (request) => {
  const query = await parseQuery(request, linesList.query);
  return json(await listLines(getDb(), query), linesList.response);
});

export const POST = serviceRoute(async (request) => {
  const body = await parseJson(request, linesCreate.request);
  return json(await createLine(getDb(), body), linesCreate.response, 201);
});
