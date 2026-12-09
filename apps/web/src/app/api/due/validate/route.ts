import { apiRoutes } from "@pocket/shared";
import { json, parseJson, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { putDueValidation } from "@/server/services/due";
import { serverToday } from "@/server/today";

const { dueValidate } = apiRoutes;

/** _Valider_ a due item: 201 when this call logged it, 200 for the same `transactionId` again. */
export const POST = serviceRoute(async (request) => {
  const body = await parseJson(request, dueValidate.request);
  const today = serverToday();
  const { response, created } = await putDueValidation(getDb(), body, {
    today,
  });
  return json(response, dueValidate.response, created ? 201 : 200);
});
