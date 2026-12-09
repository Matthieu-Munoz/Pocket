import { apiRoutes } from "@pocket/shared";
import { json, parseJson, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { createSetAsideOnce } from "@/server/services/lines";

const { linesSetAside } = apiRoutes;

/**
 * _Provision_: the pot, the bill paid from it, the savings line and the line
 * it replaces archived, all or nothing; 201 when created, 200 for the same
 * `billId` again.
 */
export const POST = serviceRoute(async (request) => {
  const body = await parseJson(request, linesSetAside.request);
  const { response, created } = await createSetAsideOnce(getDb(), body);
  return json(response, linesSetAside.response, created ? 201 : 200);
});
