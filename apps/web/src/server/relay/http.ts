// What the local-first routes (devices, me, the data home, the relay, keys,
// pairing) share: their errors past ServiceError's three, the device check,
// and base64url. A route is
//
//   export const POST = deviceRoute(async (request, viewer) => { … });
//
// Messages are 09-content's (ERROR_MESSAGES); `forbidden` is developer-only,
// as the Origin check's: no screen offers what it refuses.
import "server-only";
import {
  type ApiErrorBody,
  ERROR_MESSAGES,
  ERROR_STATUS,
  type Id,
  rateLimitedMessage,
} from "@pocket/shared";
import { pgCode, ServiceError } from "@/server/api";
import { namesAnotherViewer, withViewer } from "@/server/auth/request";
import type { Viewer } from "@/server/auth/viewer";

export type LocalFirstCode =
  | "unauthorized"
  | "device_revoked"
  | "forbidden"
  | "sync_off"
  | "epoch_stale"
  | "too_large"
  | "clock_skew"
  | "rate_limited"
  | "home_not_caught_up"
  | "home_stopped"
  | "key_refused"
  | "key_unconfirmed"
  | "wrong_pocket";

/** A refusal with one of the local-first codes; deviceRoute answers it. */
export class LocalFirstError extends Error {
  readonly status: number;
  readonly code: LocalFirstCode;
  readonly serverTime: string | undefined;
  readonly retryAfterSeconds: number | undefined;

  constructor(
    code: LocalFirstCode,
    message: string,
    extra: { serverTime?: string; retryAfterSeconds?: number } = {},
  ) {
    super(message);
    this.name = "LocalFirstError";
    this.status = ERROR_STATUS[code];
    this.code = code;
    this.serverTime = extra.serverTime;
    this.retryAfterSeconds = extra.retryAfterSeconds;
  }

  response(): Response {
    const body: ApiErrorBody = {
      error: {
        code: this.code,
        message: this.message,
        ...(this.serverTime ? { serverTime: this.serverTime } : {}),
      },
    };
    const headers =
      this.retryAfterSeconds === undefined
        ? undefined
        : { "Retry-After": String(this.retryAfterSeconds) };
    return Response.json(body, { status: this.status, headers });
  }
}

/** Developer-only: a call no screen makes (a browser as data home, revoking oneself). */
export const refused = () =>
  new LocalFirstError("forbidden", "Not allowed for this device");
export const deviceRevoked = () =>
  new LocalFirstError("device_revoked", ERROR_MESSAGES.device_revoked);
/** The proof is missing or another key's: the device gets the key by pairing or the words. */
export const keyRefused = () =>
  new LocalFirstError("key_refused", ERROR_MESSAGES.key_refused);
/** A Pocket from before proofs, until `scripts/confirm-key.ts` sets its key. */
export const keyUnconfirmed = () =>
  new LocalFirstError("key_unconfirmed", ERROR_MESSAGES.key_unconfirmed);
export const syncOff = () =>
  new LocalFirstError("sync_off", ERROR_MESSAGES.sync_off);
export const epochStale = () =>
  new LocalFirstError("epoch_stale", ERROR_MESSAGES.epoch_stale);
export const tooLarge = () =>
  new LocalFirstError("too_large", ERROR_MESSAGES.too_large);
export const clockSkew = (now: Date) =>
  new LocalFirstError("clock_skew", ERROR_MESSAGES.clock_skew, {
    serverTime: now.toISOString(),
  });
export const rateLimited = (retryAfterSeconds: number) =>
  new LocalFirstError("rate_limited", rateLimitedMessage(retryAfterSeconds), {
    retryAfterSeconds,
  });

/** The viewer's device: every route but `GET me` and `POST devices` needs one. */
export function requireDevice(viewer: Viewer): Id {
  if (viewer.deviceId === null) throw refused();
  return viewer.deviceId;
}

/** A viewer whose session has registered its device. */
export type DeviceViewer = Viewer & { deviceId: Id };

/**
 * Cloud Sync is on. With it off (`local`) the server holds no records and no
 * envelope, and takes none from any device, the data home included (§8.3
 * step 4): a flush that arrives after sync went off would put back a copy
 * the owner was told is deleted. Turning sync on (§8.2) sets the mode to
 * `cloud` first; the home then uploads its envelope and records.
 */
export function requireSync<P extends { syncMode: string }>(
  pocket: P | undefined,
): asserts pocket is P {
  if (pocket?.syncMode !== "cloud") throw syncOff();
}

/** A SQLSTATE or driver code on the error or its causes: never data. */
function failureCode(error: unknown): string {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current instanceof Error; depth++) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string" && /^[A-Z0-9_]{1,40}$/.test(code)) {
      return code;
    }
    current = current.cause;
  }
  return "unknown";
}

/**
 * Runs a write that carries a blob (a record, an envelope, a handover) so
 * that its failure never brings the blob into the log (design §9.3).
 * Drizzle's error message lists the query's params, the blob among them,
 * and a route rethrows what it doesn't answer, which Next logs with its
 * cause. A refusal (LocalFirstError, ServiceError) passes through; anything
 * else becomes a plain Error with the event and the database's code only:
 * no message, params or cause of the original.
 */
export async function withoutBlobs<T>(
  event: string,
  run: () => Promise<T>,
): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof LocalFirstError || error instanceof ServiceError) {
      throw error;
    }
    const failure = new Error(
      `[relay] ${event} failed: database error ${failureCode(error)}`,
    );
    failure.name = "RelayWriteError";
    // serverError logs the name and this code, never a message.
    Object.assign(failure, { code: failureCode(error) });
    throw failure;
  }
}

/**
 * What PostgreSQL ends when a transaction waits or runs too long, or meets
 * another's locks: lock_timeout, statement_timeout, deadlock, serialization.
 * Nothing was written; the same request may simply be sent again.
 */
const RETRYABLE = new Set(["55P03", "57014", "40P01", "40001"]);

type ContextArg<Ctx> = unknown extends Ctx ? [context?: Ctx] : [context: Ctx];

/** withViewer, also answering a thrown LocalFirstError, and 429 for a busy database. */
export function viewerRoute<Req extends Request = Request, Ctx = unknown>(
  handler: (
    request: Req,
    viewer: Viewer,
    context: Ctx,
  ) => Response | Promise<Response>,
): (request: Req, ...context: ContextArg<Ctx>) => Promise<Response> {
  return withViewer<Req, Ctx>(async (request, viewer, context) => {
    try {
      return await handler(request, viewer, context);
    } catch (error) {
      if (error instanceof LocalFirstError) return error.response();
      if (RETRYABLE.has(pgCode(error) ?? "")) return rateLimited(2).response();
      throw error;
    }
  });
}

/**
 * viewerRoute for a registered device only (403 `forbidden` before `POST
 * devices`), and only for the Pocket and device the call names
 * (`X-Pocket-Id`, `X-Pocket-Device`), when it names them: else 409
 * `wrong_pocket`.
 */
export function deviceRoute<Req extends Request = Request, Ctx = unknown>(
  handler: (
    request: Req,
    viewer: DeviceViewer,
    context: Ctx,
  ) => Response | Promise<Response>,
): (request: Req, ...context: ContextArg<Ctx>) => Promise<Response> {
  return viewerRoute<Req, Ctx>((request, viewer, context) => {
    if (namesAnotherViewer(request, viewer)) {
      throw new LocalFirstError("wrong_pocket", ERROR_MESSAGES.wrong_pocket);
    }
    const deviceId = requireDevice(viewer);
    return handler(request, { ...viewer, deviceId }, context);
  });
}

/** Bytes as base64url without padding, as the wire carries them. */
export const toBase64url = (bytes: Uint8Array): string =>
  Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString(
    "base64url",
  );

/** A base64url string the wire schema has already checked. */
export const fromBase64url = (text: string): Uint8Array =>
  new Uint8Array(Buffer.from(text, "base64url"));
