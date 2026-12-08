import { apiRoutes } from "@pocket/shared";
import { idParam, json, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { restoreTransaction } from "@/server/services/transactions";

const { transactionsRestore } = apiRoutes;

export const POST = serviceRoute(
  async (
    _request,
    _session,
    ctx: RouteContext<"/api/transactions/[id]/restore">,
  ) => {
    const id = idParam((await ctx.params).id);
    return json(
      await restoreTransaction(getDb(), id),
      transactionsRestore.response,
    );
  },
);
