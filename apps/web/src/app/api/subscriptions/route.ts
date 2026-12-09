import { apiRoutes } from "@pocket/shared";
import { json, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { listSubscriptions } from "@/server/services/subscriptions";
import { serverToday } from "@/server/today";

/** The running subscriptions and their totals over the next 12 months. */
export const GET = serviceRoute(async () => {
  const today = serverToday();
  return json(
    await listSubscriptions(getDb(), today),
    apiRoutes.subscriptions.response,
  );
});
