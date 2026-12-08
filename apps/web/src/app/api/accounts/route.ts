import { apiRoutes } from "@pocket/shared";
import { json, parseJson, parseQuery, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { createAccountOnce, listAccounts } from "@/server/services/accounts";

const { accountsList, accountsCreate } = apiRoutes;

export const GET = serviceRoute(async (request) => {
  const query = await parseQuery(request, accountsList.query);
  const accounts = await listAccounts(getDb(), query);
  return json({ accounts }, accountsList.response);
});

export const POST = serviceRoute(async (request) => {
  const body = await parseJson(request, accountsCreate.request);
  // A retry with the same id answers the stored row (200), not a duplicate.
  const { row, created } = await createAccountOnce(getDb(), body);
  return json(row, accountsCreate.response, created ? 201 : 200);
});
