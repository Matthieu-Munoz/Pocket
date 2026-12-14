// GET legacy/export.json (design §11.3, `apiRoutes.legacyExport`): Phase 6's
// export of the legacy tables, for their owner only (`./owner.ts`), which the
// first-run migration imports into the local store and checks against the
// legacy summary and balances. Removed with the legacy tables (cleanup-docs).
//
// The automatic entries due by today are logged first, as every legacy
// summary does before it computes (`getMonthSummary`): otherwise an entry due
// since the last write would be in the summary the check reads and not in
// the file it checks.
import "server-only";
import { apiRoutes, type IsoDate } from "@pocket/shared";
import type { Viewer } from "@/server/auth/viewer";
import { getDb } from "@/server/db";
import { ensureAutomaticLogged } from "@/server/services/automatic";
import { readExport } from "@/server/services/export";
import { isLegacyOwner, notLegacyOwner } from "./owner";

export async function legacyExportResponse(
  viewer: Viewer,
  opts: { now: Date; today: IsoDate },
): Promise<Response> {
  const db = getDb();
  if (!(await isLegacyOwner(db, viewer))) return notLegacyOwner();
  await ensureAutomaticLogged(db, opts.today);
  const data = await readExport(db, { now: opts.now });
  return Response.json(apiRoutes.legacyExport.response.parse(data), {
    headers: { "Cache-Control": "no-store" },
  });
}
