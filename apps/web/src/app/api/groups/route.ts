import { apiRoutes } from "@pocket/shared";
import { json, parseJson, parseQuery, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { createGroupOnce, listGroups } from "@/server/services/groups";

const { groupsList, groupsCreate } = apiRoutes;

export const GET = serviceRoute(async (request) => {
  const query = await parseQuery(request, groupsList.query);
  const groups = await listGroups(getDb(), query);
  return json({ groups }, groupsList.response);
});

export const POST = serviceRoute(async (request) => {
  const body = await parseJson(request, groupsCreate.request);
  // A retry with the same id answers the stored row (200), not a duplicate.
  const { row, created } = await createGroupOnce(getDb(), body);
  return json(row, groupsCreate.response, created ? 201 : 200);
});
