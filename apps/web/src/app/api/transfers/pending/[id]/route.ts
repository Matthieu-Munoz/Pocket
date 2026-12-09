import { apiRoutes } from "@pocket/shared";
import { idParam, json, parseJson, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import {
  deletePendingTransfer,
  updatePendingTransfer,
} from "@/server/services/transfers";

const { transfersUpdate, transfersDelete } = apiRoutes;

/** The amount actually moved; undone rows only, within what the pot has. */
export const PATCH = serviceRoute(
  async (request, ctx: RouteContext<"/api/transfers/pending/[id]">) => {
    const id = idParam((await ctx.params).id);
    const body = await parseJson(request, transfersUpdate.request);
    return json(
      await updatePendingTransfer(getDb(), id, body),
      transfersUpdate.response,
    );
  },
);

/** Soft delete (the snackbar's _Annuler_ restores it); undone rows only. */
export const DELETE = serviceRoute(
  async (_request, ctx: RouteContext<"/api/transfers/pending/[id]">) => {
    const id = idParam((await ctx.params).id);
    return json(
      await deletePendingTransfer(getDb(), id),
      transfersDelete.response,
    );
  },
);
