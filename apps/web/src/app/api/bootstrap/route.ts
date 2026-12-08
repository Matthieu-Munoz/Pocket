import { apiRoutes, POCKET_TIME_ZONE, todayIn } from "@pocket/shared";
import { json, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { getBootstrap } from "@/server/services/bootstrap";

/** The phone's cache bundle; purges transactions soft-deleted over 30 days ago first. */
export const GET = serviceRoute(async () => {
  const now = new Date();
  const today = todayIn(POCKET_TIME_ZONE, now);
  return json(
    await getBootstrap(getDb(), { today, now }),
    apiRoutes.bootstrap.response,
  );
});
