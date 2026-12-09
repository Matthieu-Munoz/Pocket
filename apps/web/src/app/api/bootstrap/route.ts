import { apiRoutes } from "@pocket/shared";
import { json, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { getBootstrap } from "@/server/services/bootstrap";
import { serverToday } from "@/server/today";

/** The phone's cache bundle; purges transactions soft-deleted over 30 days ago first. */
export const GET = serviceRoute(async () => {
  const now = new Date();
  const today = serverToday(now);
  return json(
    await getBootstrap(getDb(), { today, now }),
    apiRoutes.bootstrap.response,
  );
});
