import { apiRoutes } from "@pocket/shared";
import { json, parseJson, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { markCheckInDone } from "@/server/services/checkin";

const { checkInDone } = apiRoutes;

/** _Terminer_: the week (any of its days) marked done once; later calls answer the stored row. */
export const POST = serviceRoute(async (request) => {
  const body = await parseJson(request, checkInDone.request);
  return json(
    await markCheckInDone(getDb(), body, { now: new Date() }),
    checkInDone.response,
  );
});
