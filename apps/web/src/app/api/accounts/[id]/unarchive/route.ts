import { apiRoutes } from "@pocket/shared";
import { idParam, json, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { unarchiveAccount } from "@/server/services/accounts";

export const POST = serviceRoute(
  async (
    _request,
    _session,
    ctx: RouteContext<"/api/accounts/[id]/unarchive">,
  ) => {
    const id = idParam((await ctx.params).id);
    return json(
      await unarchiveAccount(getDb(), id),
      apiRoutes.accountsUnarchive.response,
    );
  },
);
