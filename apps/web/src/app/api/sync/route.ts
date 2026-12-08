import { apiRoutes, POCKET_TIME_ZONE, todayIn } from "@pocket/shared";
import { json, parseJson, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { runSync, syncBatchSchema } from "@/server/services/sync";

/**
 * The phone's queue, in order. The body is `apiRoutes.sync.request`, each op
 * checked on its own (`syncBatchSchema`): a bad op is rejected alone.
 */
export const POST = serviceRoute(async (request) => {
  const { ops } = await parseJson(request, syncBatchSchema);
  const today = todayIn(POCKET_TIME_ZONE, new Date());
  return json(await runSync(getDb(), ops, { today }), apiRoutes.sync.response);
});
