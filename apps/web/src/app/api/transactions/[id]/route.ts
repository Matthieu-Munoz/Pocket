import { apiRoutes, POCKET_TIME_ZONE, todayIn } from "@pocket/shared";
import { idParam, json, parseJson, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import {
  deleteTransaction,
  putTransaction,
} from "@/server/services/transactions";

const { transactionsUpsert, transactionsDelete } = apiRoutes;

/** Idempotent upsert by the client's id: 201 when this write created the row, 200 after. */
export const PUT = serviceRoute(
  async (request, _session, ctx: RouteContext<"/api/transactions/[id]">) => {
    const id = idParam((await ctx.params).id);
    const body = await parseJson(request, transactionsUpsert.request);
    const today = todayIn(POCKET_TIME_ZONE, new Date());
    const { response, created } = await putTransaction(getDb(), id, body, {
      today,
    });
    return json(response, transactionsUpsert.response, created ? 201 : 200);
  },
);

export const DELETE = serviceRoute(
  async (_request, _session, ctx: RouteContext<"/api/transactions/[id]">) => {
    const id = idParam((await ctx.params).id);
    return json(
      await deleteTransaction(getDb(), id),
      transactionsDelete.response,
    );
  },
);
