import { apiRoutes } from "@pocket/shared";
import {
  idParam,
  json,
  monthParam,
  parseJson,
  serviceRoute,
} from "@/server/api";
import { getDb } from "@/server/db";
import { deleteOverride, putOverride } from "@/server/services/lines";

const { lineOverridesPut, lineOverridesDelete } = apiRoutes;

type Ctx = RouteContext<"/api/lines/[id]/overrides/[month]">;

export const PUT = serviceRoute(async (request, _session, ctx: Ctx) => {
  const params = await ctx.params;
  const id = idParam(params.id);
  const month = monthParam(params.month);
  const { amount } = await parseJson(request, lineOverridesPut.request);
  return json(
    await putOverride(getDb(), id, month, amount),
    lineOverridesPut.response,
  );
});

export const DELETE = serviceRoute(async (_request, _session, ctx: Ctx) => {
  const params = await ctx.params;
  const id = idParam(params.id);
  const month = monthParam(params.month);
  await deleteOverride(getDb(), id, month);
  return json({ ok: true }, lineOverridesDelete.response);
});
