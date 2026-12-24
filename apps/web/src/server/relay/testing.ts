// For this lane's integration tests (never imported by app code): call a
// local-first route handler as a client would, and give an account more
// devices on the same Pocket. The test file mocks `@/server/db` itself.
import { randomBytes } from "node:crypto";
import { type Db, schema, sql } from "@pocket/db";
import {
  type ApiErrorBody,
  type ApiRouteName,
  apiRoutes,
  type DevicePlatform,
  type Id,
  keyVerifier,
} from "@pocket/shared";
import type { z } from "zod";
import { createSession, hashToken } from "@/server/auth/sessions";
import type { TestAccount } from "@/server/auth/testing";

const MODULES = {
  me: () => import("@/app/api/me/route"),
  devicesRegister: () => import("@/app/api/devices/route"),
  devicesUpdate: () => import("@/app/api/devices/[id]/route"),
  devicesRevoke: () => import("@/app/api/devices/[id]/route"),
  devicesKey: () => import("@/app/api/devices/key/route"),
  pocketSyncMode: () => import("@/app/api/pocket/sync-mode/route"),
  pocketHome: () => import("@/app/api/pocket/home/route"),
  syncPull: () => import("@/app/api/sync/changes/route"),
  syncPush: () => import("@/app/api/sync/changes/route"),
  keysEnvelopeGet: () => import("@/app/api/keys/envelope/route"),
  keysEnvelopePut: () => import("@/app/api/keys/envelope/route"),
  keysRotate: () => import("@/app/api/keys/rotate/route"),
  pairingsCreate: () => import("@/app/api/pairings/route"),
  pairingsApprove: () => import("@/app/api/pairings/[id]/route"),
  pairingsPoll: () => import("@/app/api/pairings/[id]/route"),
} satisfies Partial<Record<ApiRouteName, () => Promise<unknown>>>;

/** The routes this lane serves. */
export type LaneRoute = keyof typeof MODULES;
export const LANE_ROUTES = Object.keys(MODULES) as LaneRoute[];

type Handler = (
  request: Request,
  context: { params: Promise<Record<string, string>> },
) => Promise<Response>;

export type CallOptions = {
  headers?: Record<string, string>;
  id?: string;
  body?: unknown;
  rawBody?: string;
  query?: Record<string, string>;
};

export type CallResult = { status: number; body: unknown; headers: Headers };

export async function call(
  key: LaneRoute,
  opts: CallOptions = {},
): Promise<CallResult> {
  const route = apiRoutes[key];
  const mod = (await MODULES[key]()) as Record<string, Handler | undefined>;
  const handler = mod[route.method];
  if (!handler) throw new Error(`${key}: no ${route.method}`);
  const path = route.path.replace(":id", opts.id ?? "");
  const search = opts.query ? `?${new URLSearchParams(opts.query)}` : "";
  const body =
    opts.rawBody ??
    (opts.body === undefined ? undefined : JSON.stringify(opts.body));
  const res = await handler(
    new Request(`http://localhost:3000${path}${search}`, {
      method: route.method,
      headers: {
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...opts.headers,
      },
      body,
    }),
    {
      params: Promise.resolve<Record<string, string>>(
        opts.id ? { id: opts.id } : {},
      ),
    },
  );
  const text = await res.text();
  return {
    status: res.status,
    body: text ? JSON.parse(text) : null,
    headers: res.headers,
  };
}

/** The body parsed with the route's response schema (throws on an error body). */
export function ok<K extends LaneRoute>(
  key: K,
  res: CallResult,
): z.output<(typeof apiRoutes)[K]["response"]> {
  if (res.status >= 400) {
    throw new Error(`${key}: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return apiRoutes[key].response.parse(res.body) as z.output<
    (typeof apiRoutes)[K]["response"]
  >;
}

/** `status code` of an error answer, e.g. `409 sync_off`. */
export function failure(res: CallResult): string {
  const code = (res.body as ApiErrorBody | null)?.error?.code ?? "?";
  return `${res.status} ${code}`;
}

export const b64 = (bytes: Uint8Array): string =>
  Buffer.from(bytes).toString("base64url");
export const randomB64 = (n: number): string => b64(randomBytes(n));

/** The relay proof of the test Pockets' data key (random: no test holds a key). */
export const PROOF = randomB64(32);
/** A proof's verifier, as the wire carries it. */
export const verifier = keyVerifier;
const verifierBytes = (proof: string) =>
  new Uint8Array(Buffer.from(keyVerifier(proof), "base64url"));

/** The Pocket's key is `proof`'s, and every device it has so far has shown it. */
export async function confirmKey(
  db: Db,
  pocketId: Id,
  proof: string = PROOF,
): Promise<void> {
  const key = { keyVerifier: verifierBytes(proof) };
  await db
    .update(schema.pockets)
    .set(key)
    .where(sql`${schema.pockets.id} = ${pocketId}`);
  await db
    .update(schema.devices)
    .set(key)
    .where(sql`${schema.devices.pocketId} = ${pocketId}`);
}

/** A well-formed HLC at `millis` for `deviceId`. */
export const hlcAt = (millis: number, deviceId: Id, counter = "0000") =>
  `${String(millis).padStart(13, "0")}-${counter}-${deviceId}`;

export type TestDevice = {
  deviceId: Id;
  sessionId: Id;
  token: string;
  bearer: { Authorization: string };
  cookie: { Cookie: string };
};

/** Another registered device on `account`'s Pocket, with its own bound session. */
export async function addDevice(
  db: Db,
  account: TestAccount,
  platform: DevicePlatform,
  label: string,
): Promise<TestDevice> {
  const [device] = await db
    .insert(schema.devices)
    .values({
      pocketId: account.pocketId,
      userId: account.userId,
      platform,
      label,
      publicKey: new Uint8Array(randomBytes(32)),
    })
    .returning({ id: schema.devices.id });
  if (!device) throw new Error("addDevice: insert failed");
  const { token } = await createSession(
    db,
    account.userId,
    platform === "android" ? "mobile" : "web",
    new Date(),
    device.id,
  );
  const [session] = await db
    .select({ id: schema.sessions.id })
    .from(schema.sessions)
    .where(sql`${schema.sessions.tokenHash} = ${hashToken(token)}`);
  if (!session) throw new Error("addDevice: no session");
  return {
    deviceId: device.id,
    sessionId: session.id,
    token,
    bearer: { Authorization: `Bearer ${token}` },
    cookie: { Cookie: `pocket_session=${token}` },
  };
}
