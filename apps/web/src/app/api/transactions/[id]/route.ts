import { apiRoutes } from "@pocket/shared";
import { idParam, json, parseJson, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import {
  deleteTransaction,
  putTransaction,
} from "@/server/services/transactions";
import { serverToday } from "@/server/today";

const { transactionsUpsert, transactionsDelete } = apiRoutes;

/** Idempotent upsert by the client's id: 201 when this write created the row, 200 after. */
export const PUT = serviceRoute(
  async (request, ctx: RouteContext<"/api/transactions/[id]">) => {
    const id = idParam((await ctx.params).id);
    const body = await parseJson(request, transactionsUpsert.request);
    const today = serverToday();
    const { response, created } = await putTransaction(getDb(), id, body, {
      today,
    });
    return json(response, transactionsUpsert.response, created ? 201 : 200);
  },
);

export const DELETE = serviceRoute(
  async (_request, ctx: RouteContext<"/api/transactions/[id]">) => {
    const id = idParam((await ctx.params).id);
    return json(
      await deleteTransaction(getDb(), id),
      transactionsDelete.response,
    );
  },
);
