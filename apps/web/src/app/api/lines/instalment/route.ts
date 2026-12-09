import { apiRoutes } from "@pocket/shared";
import { json, parseJson, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { createInstalmentOnce } from "@/server/services/lines";

const { linesInstalment } = apiRoutes;

/** _Paiement en plusieurs fois_: 201 when created, 200 for the same `id` again. */
export const POST = serviceRoute(async (request) => {
  const body = await parseJson(request, linesInstalment.request);
  const { response, created } = await createInstalmentOnce(getDb(), body);
  return json(response, linesInstalment.response, created ? 201 : 200);
});
