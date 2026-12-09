import { apiRoutes } from "@pocket/shared";
import { idParam, json, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { restorePendingTransfer } from "@/server/services/transfers";

const { transfersRestore } = apiRoutes;

/** The snackbar's undo after a delete: the row back, re-checked against its pot. */
export const POST = serviceRoute(
  async (
    _request,
    ctx: RouteContext<"/api/transfers/pending/[id]/restore">,
  ) => {
    const id = idParam((await ctx.params).id);
    return json(
      await restorePendingTransfer(getDb(), id),
      transfersRestore.response,
    );
  },
);
