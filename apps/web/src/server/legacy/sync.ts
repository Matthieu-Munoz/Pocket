// POST sync once the legacy routes are read-only (design §11.3: "send the
// old queue through the old POST sync, still accepted for this one step";
// plan, Decisions).
//
// With `POCKET_LEGACY_READ_ONLY` off, the route runs as it always has. On:
//
// - no session (the Phase 6 APK, which has none), or a session with no
//   device: 410 `migrated`, so the old app fails loudly;
// - a signed-in user who isn't the legacy owner: 403;
// - the owner's device, while their migration hasn't passed its check:
//   every batch runs (`runSync`). The phone sends its queue batch after
//   batch (`SYNC_BATCH_MAX`), and a failed check leaves the Phase 6 data in
//   use, so what the owner logs then is sent on _Réessayer_: the step stays
//   open until the migration is past it, not for one batch;
// - once it is past (`pastMigration`): 410, except a batch whose every op
//   the server already holds (the same batch resent after a kill between
//   the answer and the phone saving it): it gets its stored results back
//   and writes nothing.
//
// Past the check means the owner's Pocket holds its key on the server (the
// phrase's envelope, made right after the check), has ever held a record
// (`last_seq` > 0: the upload), or keeps its data on one device (`local`,
// which deletes the envelopes and records but not `last_seq`). None of these
// can happen before the check passes. One can go back: turning sync off
// before the upload (`last_seq` still 0) deletes the envelope, and turning it
// on again leaves the Pocket with no envelope until the new one is put, so
// for that window the step is open again. Only a stale Phase 6 client would
// call this route then (wave LB's review, left with the legacy routes'
// removal).
import "server-only";
import { type Db, schema, sql } from "@pocket/db";
import type { Id } from "@pocket/shared";
import { connection } from "next/server";
import {
  bodyExceeds,
  forbidden,
  isCrossOriginCookieWrite,
  readToken,
  tooLarge,
} from "@/server/auth/request";
import { readSession } from "@/server/auth/sessions";
import { resolveViewer } from "@/server/auth/viewer";
import { getDb } from "@/server/db";
import { isLegacyOwner, notLegacyOwner } from "./owner";
import { legacyReadOnly, migrated } from "./read-only";

const { keyEnvelopes, pockets, syncOps } = schema;

/** Whether the owner's migration is past its check (see above). */
export async function pastMigration(db: Db, pocketId: Id): Promise<boolean> {
  const [row] = await db
    .select({
      past: sql<boolean>`${pockets.lastSeq} > 0 or ${pockets.syncMode} = 'local' or exists (select 1 from ${keyEnvelopes} where ${keyEnvelopes.pocketId} = ${pockets.id})`,
    })
    .from(pockets)
    .where(sql`${pockets.id} = ${pocketId}`);
  return row?.past ?? true;
}

/** The op ids of a body, or null when it isn't a batch (the handler answers its 400). */
async function opIdsOf(request: Request): Promise<string[] | null> {
  try {
    const body = (await request.clone().json()) as { ops?: unknown };
    if (!Array.isArray(body.ops)) return null;
    return body.ops.map((op) =>
      typeof op === "object" && op !== null && "opId" in op
        ? String((op as { opId: unknown }).opId)
        : "",
    );
  } catch {
    return null;
  }
}

/** Whether the server already holds a result for every op (a resent batch). */
async function allHeld(db: Db, opIds: string[]): Promise<boolean> {
  if (opIds.length === 0) return false;
  const uuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!opIds.every((id) => uuid.test(id))) return false;
  const rows = await db
    .select({ opId: syncOps.opId })
    .from(syncOps)
    .where(
      sql`${syncOps.opId} in (${sql.join(
        opIds.map((id) => sql`${id}::uuid`),
        sql`, `,
      )})`,
    );
  return new Set(rows.map((r) => r.opId)).size === new Set(opIds).size;
}

/**
 * Wraps `POST sync`'s handler (itself a `serviceRoute`) with the read-only
 * rule above. Off, the handler runs as it is.
 */
export function legacySyncRoute(
  handler: (request: Request) => Promise<Response>,
): (request: Request) => Promise<Response> {
  return async (request) => {
    if (!legacyReadOnly()) return handler(request);
    if (isCrossOriginCookieWrite(request)) return forbidden();
    await connection();
    if (await bodyExceeds(request)) return tooLarge();
    const db = getDb();
    const token = readToken(request);
    const session = token ? await readSession(db, token) : null;
    const viewer = session ? await resolveViewer(db, session) : null;
    if (!viewer) return migrated();
    if (!(await isLegacyOwner(db, viewer))) return notLegacyOwner();
    if (viewer.deviceId === null) return migrated();

    if (await pastMigration(db, viewer.pocketId)) {
      const opIds = await opIdsOf(request);
      if (opIds && (await allHeld(db, opIds))) return handler(request);
      return migrated();
    }
    return handler(request);
  };
}
