import { apiRoutes } from "@pocket/shared";
import { json, parseJson, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { getSetupState, patchSetup } from "@/server/services/setup";

const { setupGet, setupPatch } = apiRoutes;

export const GET = serviceRoute(async () =>
  json(await getSetupState(getDb()), setupGet.response),
);

export const PATCH = serviceRoute(async (request) => {
  const patch = await parseJson(request, setupPatch.request);
  return json(await patchSetup(getDb(), patch), setupPatch.response);
});
