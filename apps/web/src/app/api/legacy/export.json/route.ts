// GET /api/legacy/export.json: the legacy tables for the first-run migration,
// the owner's only (design §11.3). Removed with the legacy tables.
import { withViewer } from "@/server/auth/request";
import { ownSiteOnly } from "@/server/cross-site";
import { legacyExportResponse } from "@/server/legacy/export";
import { serverToday } from "@/server/today";

export const GET = ownSiteOnly(
  withViewer(async (_request, viewer) => {
    const now = new Date();
    return legacyExportResponse(viewer, { now, today: serverToday(now) });
  }),
);
