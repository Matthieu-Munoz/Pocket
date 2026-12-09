import { apiRoutes } from "@pocket/shared";
import { json, parseJson, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { createSetAside } from "@/server/services/lines";

const { linesSetAside } = apiRoutes;

/** _Provision_: the pot, the bill paid from it and the savings line, all or nothing. */
export const POST = serviceRoute(async (request) => {
  const body = await parseJson(request, linesSetAside.request);
  return json(await createSetAside(getDb(), body), linesSetAside.response, 201);
});
