// GET /api/export.zip: one CSV per table, for a French spreadsheet
// (patterns.md § Export, 09-content § Export files).
import { serviceRoute } from "@/server/api";
import { ownSiteOnly } from "@/server/cross-site";
import { getDb } from "@/server/db";
import { exportZipResponse } from "@/server/services/export";
import { serverToday } from "@/server/today";

export const GET = ownSiteOnly(
  serviceRoute(async () => {
    const now = new Date();
    return exportZipResponse(getDb(), { now, today: serverToday(now) });
  }),
);
