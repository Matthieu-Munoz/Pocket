// The legacy domain routes once the data lives on the devices (local-first
// plan, Decisions: the legacy routes stay read-only; design §11.2): every
// write answers 410 `migrated` (_Nouvelle version disponible_), so an old
// app's write fails loudly instead of landing where nothing reads it.
//
// Behind one switch, `POCKET_LEGACY_READ_ONLY=1`, off by default: the web and
// Android apps write through these routes until wave LC moves them onto the
// local store, and the deploy that ships the move turns it on. Reads stay
// open (the migration's check reads the legacy summary and balances);
// `POST sync` has its own rule (`./sync.ts`). `serviceRoute` asks
// `refusedLegacyWrite` first, so every domain route is covered by one place.
import "server-only";
import {
  type ApiErrorBody,
  ERROR_MESSAGES,
  ERROR_STATUS,
} from "@pocket/shared";

const READS = new Set(["GET", "HEAD", "OPTIONS"]);

/** On unless unset, empty, `0` or `false` (as `env.ts`'s flags). Read per request. */
export function legacyReadOnly(): boolean {
  const v = (process.env.POCKET_LEGACY_READ_ONLY ?? "").trim().toLowerCase();
  return v !== "" && v !== "0" && v !== "false";
}

/** 410 `migrated`, _Nouvelle version disponible_. */
export function migrated(): Response {
  const body: ApiErrorBody = {
    error: { code: "migrated", message: ERROR_MESSAGES.migrated },
  };
  return Response.json(body, { status: ERROR_STATUS.migrated });
}

/** The 410 for a write to a legacy domain route while the switch is on; null otherwise. */
export function refusedLegacyWrite(request: Request): Response | null {
  if (READS.has(request.method.toUpperCase())) return null;
  return legacyReadOnly() ? migrated() : null;
}
