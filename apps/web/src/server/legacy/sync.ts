// POST sync once the legacy routes are read-only (design §11.3; plan,
// Decisions: the owner's old queue is accepted once per device).
//
// With `POCKET_LEGACY_READ_ONLY` off, the route runs as it always has. On:
//
// - no session (the Phase 6 APK, which has none), or a session with no
//   device: 410 `migrated`, so the old app fails loudly;
// - a signed-in user who isn't the legacy owner: 403;
// - the owner's device, the first time: the batch runs (`runSync`), and the
//   device is marked as having sent its queue; a batch that fails (400,
//   5xx) doesn't use the device's turn;
// - after that, 410, except a batch whose every op the server already holds
//   (the same batch resent after a kill between the answer and the phone
//   saving it): it gets its stored results back and writes nothing.
//
// The mark is a `sync_ops` row whose `op_id` is derived from the device id
// (no client op can have it): `sync_ops` is a legacy table, dropped with the
// rest (design §11.6), so the bridge adds no table.
import "server-only";
import { createHash } from "node:crypto";
import { type Db, schema, sql } from "@pocket/db";
import type { Id, SyncResult } from "@pocket/shared";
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

const { syncOps } = schema;

/** The `sync_ops.op_id` that marks a device's queue as sent: a UUID (v8) from its id. */
export function legacySyncMark(deviceId: Id): Id {
  const h = createHash("sha256")
    .update(`pocket/legacy-sync/v1|${deviceId}`)
    .digest();
  h[6] = ((h[6] ?? 0) & 0x0f) | 0x80;
  h[8] = ((h[8] ?? 0) & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString("hex");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}` as Id;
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

const MARK_RESULT = (opId: Id): SyncResult => ({ opId, status: "ok" });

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

    const mark = legacySyncMark(viewer.deviceId);
    const [first] = await db
      .insert(syncOps)
      .values({ opId: mark, result: MARK_RESULT(mark) })
      .onConflictDoNothing({ target: syncOps.opId })
      .returning({ id: syncOps.id });
    if (!first) {
      const opIds = await opIdsOf(request);
      if (opIds && (await allHeld(db, opIds))) return handler(request);
      return migrated();
    }
    // The device's turn is used only by a batch that went through.
    const release = () =>
      db.delete(syncOps).where(sql`${syncOps.id} = ${first.id}`);
    let response: Response;
    try {
      response = await handler(request);
    } catch (error) {
      await release();
      throw error;
    }
    if (!response.ok) await release();
    return response;
  };
}
