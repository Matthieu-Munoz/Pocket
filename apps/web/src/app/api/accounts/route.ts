import { apiRoutes } from "@pocket/shared";
import { json, parseJson, parseQuery, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { createAccount, listAccounts } from "@/server/services/accounts";

const { accountsList, accountsCreate } = apiRoutes;

export const GET = serviceRoute(async (request) => {
  const query = await parseQuery(request, accountsList.query);
  const accounts = await listAccounts(getDb(), query);
  return json({ accounts }, accountsList.response);
});

export const POST = serviceRoute(async (request) => {
  const body = await parseJson(request, accountsCreate.request);
  return json(await createAccount(getDb(), body), accountsCreate.response, 201);
});
