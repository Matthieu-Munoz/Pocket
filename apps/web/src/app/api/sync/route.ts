import { apiRoutes } from "@pocket/shared";
import { json, parseJson, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { runSync, syncBatchSchema } from "@/server/services/sync";
import { serverToday } from "@/server/today";

/**
 * The phone's queue, in order. The body is `apiRoutes.sync.request`, each op
 * checked on its own (`syncBatchSchema`): a bad op is rejected alone.
 */
export const POST = serviceRoute(async (request) => {
  const { ops } = await parseJson(request, syncBatchSchema);
  const today = serverToday();
  return json(await runSync(getDb(), ops, { today }), apiRoutes.sync.response);
});
