import { apiRoutes } from "@pocket/shared";
import { idParam, json, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { unarchiveGroup } from "@/server/services/groups";

export const POST = serviceRoute(
  async (
    _request,
    _session,
    ctx: RouteContext<"/api/groups/[id]/unarchive">,
  ) => {
    const id = idParam((await ctx.params).id);
    return json(
      await unarchiveGroup(getDb(), id),
      apiRoutes.groupsUnarchive.response,
    );
  },
);
