// GET legacy/export.json (design §11.3, `apiRoutes.legacyExport`): Phase 6's
// export of the legacy tables, for their owner only (`./owner.ts`), which the
// first-run migration imports into the local store and checks against the
// legacy summary and balances. Removed with the legacy tables (cleanup-docs).
//
// The file holds the automatic entries due by today, as every legacy summary
// does (`getMonthSummary`): otherwise an entry due since the last write would
// be in the summary the check reads and not in the file it checks. They are
// logged in a transaction that is always rolled back: reading the file
// writes nothing.
import "server-only";
import type { Db } from "@pocket/db";
import { apiRoutes, type IsoDate } from "@pocket/shared";
import type { Viewer } from "@/server/auth/viewer";
import { getDb } from "@/server/db";
import { ensureAutomaticLogged } from "@/server/services/automatic";
import { readExport } from "@/server/services/export";
import { isLegacyOwner, notLegacyOwner } from "./owner";

/** Carries a rolled-back transaction's answer out of it. */
class Discarded<T> extends Error {
  readonly value: T;
  constructor(value: T) {
    super("rolled back on purpose");
    this.value = value;
  }
}

/** What `run` answers, everything it wrote undone. */
async function withoutWriting<T>(
  db: Db,
  run: (db: Db) => Promise<T>,
): Promise<T> {
  try {
    return await db.transaction(async (tx) => {
      // A transaction does all the services ask of a `Db` (their own become
      // savepoints).
      throw new Discarded(await run(tx as unknown as Db));
    });
  } catch (error) {
    if (error instanceof Discarded) return error.value as T;
    throw error;
  }
}

export async function legacyExportResponse(
  viewer: Viewer,
  opts: { now: Date; today: IsoDate },
): Promise<Response> {
  const db = getDb();
  if (!(await isLegacyOwner(db, viewer))) return notLegacyOwner();
  const data = await withoutWriting(db, async (scratch) => {
    await ensureAutomaticLogged(scratch, opts.today);
    return readExport(scratch, { now: opts.now });
  });
  return Response.json(apiRoutes.legacyExport.response.parse(data), {
    headers: { "Cache-Control": "no-store" },
  });
}
