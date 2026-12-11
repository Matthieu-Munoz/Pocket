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
import { withViewer } from "@/server/auth/request";
import type { Viewer } from "@/server/auth/viewer";

export type LocalFirstCode =
  | "forbidden"
  | "sync_off"
  | "epoch_stale"
  | "too_large"
  | "clock_skew"
  | "rate_limited";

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

type ContextArg<Ctx> = unknown extends Ctx ? [context?: Ctx] : [context: Ctx];

/** withViewer, also answering a thrown LocalFirstError. */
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
      throw error;
    }
  });
}

/** viewerRoute for a registered device only (403 `forbidden` before `POST devices`). */
export function deviceRoute<Req extends Request = Request, Ctx = unknown>(
  handler: (
    request: Req,
    viewer: DeviceViewer,
    context: Ctx,
  ) => Response | Promise<Response>,
): (request: Req, ...context: ContextArg<Ctx>) => Promise<Response> {
  return viewerRoute<Req, Ctx>((request, viewer, context) => {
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
