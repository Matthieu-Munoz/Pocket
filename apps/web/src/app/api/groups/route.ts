import { apiRoutes } from "@pocket/shared";
import { json, parseJson, parseQuery, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { createGroup, listGroups } from "@/server/services/groups";

const { groupsList, groupsCreate } = apiRoutes;

export const GET = serviceRoute(async (request) => {
  const query = await parseQuery(request, groupsList.query);
  const groups = await listGroups(getDb(), query);
  return json({ groups }, groupsList.response);
});

export const POST = serviceRoute(async (request) => {
  const body = await parseJson(request, groupsCreate.request);
  return json(await createGroup(getDb(), body), groupsCreate.response, 201);
});
