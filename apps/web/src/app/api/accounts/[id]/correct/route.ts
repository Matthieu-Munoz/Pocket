import { apiRoutes, POCKET_TIME_ZONE, todayIn } from "@pocket/shared";
import { idParam, json, parseJson, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { correctBalance } from "@/server/services/correct";

const { accountsCorrect } = apiRoutes;

/** The balance the bank shows: one adjustment dated today, or none when it's the same. */
export const POST = serviceRoute(
  async (request, ctx: RouteContext<"/api/accounts/[id]/correct">) => {
    const id = idParam((await ctx.params).id);
    const body = await parseJson(request, accountsCorrect.request);
    const today = todayIn(POCKET_TIME_ZONE, new Date());
    return json(
      await correctBalance(getDb(), id, body, { today }),
      accountsCorrect.response,
    );
  },
);
