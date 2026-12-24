// The legacy domain routes once the data lives on the devices (local-first
// plan, Decisions: the legacy routes stay read-only; design §11.2): every
// write answers 410 `migrated` (_Nouvelle version disponible_), so an old
// app's write fails loudly instead of landing where nothing reads it.
//
// Always, unless `POCKET_LEGACY_READ_ONLY=0` opens them (the rollback of
// design §11.5, and the services' tests): no value, or any other, keeps them
// closed. Reads are the
// legacy owner's only (Phase 7 plan, Task K3): 401 with no session, 403 to
// anyone else; the phone's migration check signs in before it reads the
// legacy summary and balances. `POST sync` has its own rule (`./sync.ts`).
// `serviceRoute` asks `refusedLegacyRequest` first, so every domain route is
// covered by one place.
import "server-only";
import {
  type ApiErrorBody,
  ERROR_MESSAGES,
  ERROR_STATUS,
} from "@pocket/shared";
import { serverError } from "@/server/api";
import { requireViewer } from "@/server/auth/request";
import { getDb } from "@/server/db";
import { legacyRoutesOpen } from "@/server/env";
import { isLegacyOwner, notLegacyOwner } from "./owner";

const READS = new Set(["GET", "HEAD", "OPTIONS"]);

/** On unless `POCKET_LEGACY_READ_ONLY` is exactly `0`. Read per request. */
export function legacyReadOnly(): boolean {
  return !legacyRoutesOpen(process.env);
}

/** 410 `migrated`, _Nouvelle version disponible_. */
export function migrated(): Response {
  const body: ApiErrorBody = {
    error: { code: "migrated", message: ERROR_MESSAGES.migrated },
  };
  return Response.json(body, { status: ERROR_STATUS.migrated });
}

/** The 410 for a write to a legacy domain route ; null once they are opened. */
export function refusedLegacyWrite(request: Request): Response | null {
  if (READS.has(request.method.toUpperCase())) return null;
  return legacyReadOnly() ? migrated() : null;
}

/**
 * Unless the routes are opened: a write's 410, or for a read, 401 with no session
 * and 403 to a viewer who isn't the legacy owner; null when the request may
 * run.
 */
export async function refusedLegacyRequest(
  request: Request,
): Promise<Response | null> {
  if (!legacyReadOnly()) return null;
  if (!READS.has(request.method.toUpperCase())) return migrated();
  try {
    const viewer = await requireViewer(request);
    return (await isLegacyOwner(getDb(), viewer)) ? null : notLegacyOwner();
  } catch (error) {
    if (error instanceof Response) return error;
    return serverError(error);
  }
}
