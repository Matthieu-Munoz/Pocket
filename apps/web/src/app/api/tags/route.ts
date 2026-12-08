import { apiRoutes } from "@pocket/shared";
import { json, serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { listTags } from "@/server/services/tags";

const { tagsList } = apiRoutes;

export const GET = serviceRoute(async () =>
  json({ tags: await listTags(getDb()) }, tagsList.response),
);
