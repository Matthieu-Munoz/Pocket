import { apiRoutes } from "@pocket/shared";
import { json, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { listPendingTransfers } from "@/server/services/transfers";

const { transfersPending } = apiRoutes;

/** _Virements à faire_: live and undone, oldest first. */
export const GET = serviceRoute(async () =>
  json(await listPendingTransfers(getDb()), transfersPending.response),
);
