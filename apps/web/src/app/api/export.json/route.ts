// GET /api/export.json: everything, one JSON file (patterns.md § Export).
import { serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { exportJsonResponse } from "@/server/services/export";
import { serverToday } from "@/server/today";

export const GET = serviceRoute(async () => {
  const now = new Date();
  return exportJsonResponse(getDb(), { now, today: serverToday(now) });
});
