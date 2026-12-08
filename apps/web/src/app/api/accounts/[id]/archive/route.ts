import { apiRoutes } from "@pocket/shared";
import { idParam, json, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { archiveAccount } from "@/server/services/accounts";

export const POST = serviceRoute(
  async (
    _request,
    _session,
    ctx: RouteContext<"/api/accounts/[id]/archive">,
  ) => {
    const id = idParam((await ctx.params).id);
    return json(
      await archiveAccount(getDb(), id),
      apiRoutes.accountsArchive.response,
    );
  },
);
