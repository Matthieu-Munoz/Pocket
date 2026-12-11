import { apiRoutes } from "@pocket/shared";
import { idParam, json, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { unarchivePot } from "@/server/services/pots";

/** _Désarchiver_ a pot (Phase 6): 409 while its account is archived. */
export const POST = serviceRoute(
  async (_request, ctx: RouteContext<"/api/pots/[id]/unarchive">) => {
    const id = idParam((await ctx.params).id);
    return json(
      await unarchivePot(getDb(), id),
      apiRoutes.potsUnarchive.response,
    );
  },
);
