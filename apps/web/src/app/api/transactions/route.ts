import { apiRoutes } from "@pocket/shared";
import { json, parseQuery, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { listRules } from "@/server/services/settings";
import { listTransactions } from "@/server/services/transactions";

const { transactionsList } = apiRoutes;

export const GET = serviceRoute(async (request) => {
  const query = await parseQuery(request, transactionsList.query);
  const db = getDb();
  return json(
    await listTransactions(db, query, await listRules(db)),
    transactionsList.response,
  );
});
