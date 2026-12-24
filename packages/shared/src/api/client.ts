// The typed API client used by Android and the web's client components:
// one function per route in `apiRoutes`, request bodies checked before
// sending, responses parsed with the route's schema.
import type { z } from "zod";
import { SCHEMA_MESSAGES } from "../domain/messages";
import { ApiError, apiErrorBodySchema, ERROR_MESSAGES } from "./errors";
import { type ApiRoute, type ApiRoutes, apiRoutes } from "./routes";

export { ApiError } from "./errors";

/** The part of a fetch Response the client reads. */
export type ResponseLike = {
  status: number;
  ok: boolean;
  headers: { get(name: string): string | null };
  text(): Promise<string>;
};

/** The part of `fetch` the client calls (the shared package has no DOM types). */
export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string },
) => Promise<ResponseLike>;

export type ApiClientOptions = {
  /** `https://pocket.example.fr`, or `""` for same-origin calls from the web. */
  baseUrl: string;
  fetch?: FetchLike;
  /**
   * The session token, sent as `Authorization: Bearer` (Android; the web
   * uses the `pocket_session` cookie and passes none). Null: no header.
   */
  getToken?: () => string | null | Promise<string | null>;
  /**
   * The Pocket and device of the store these calls are for. The server
   * refuses (409 `wrong_pocket`) when the session is another's: a page
   * whose cookie changed under it never writes into the new account.
   */
  getIdentity?: () => { pocketId: string; deviceId: string } | null;
};

/** Which Pocket and device a call is for (`getIdentity`). */
export const POCKET_ID_HEADER = "X-Pocket-Id";
export const DEVICE_ID_HEADER = "X-Pocket-Device";

type ParamKeys<P extends string> =
  P extends `${string}:${infer K}/${infer Rest}`
    ? K | ParamKeys<`/${Rest}`>
    : P extends `${string}:${infer K}`
      ? K
      : never;

type ParamsArg<R extends ApiRoute> = [ParamKeys<R["path"]>] extends [never]
  ? unknown
  : { params: Record<ParamKeys<R["path"]>, string> };
type BodyArg<R extends ApiRoute> = R extends {
  request: infer Q extends z.ZodType;
}
  ? { body: z.input<Q> }
  : unknown;
type QueryArg<R extends ApiRoute> = R extends {
  query: infer Q extends z.ZodType;
}
  ? { query?: z.input<Q> }
  : unknown;

export type RouteArgs<R extends ApiRoute> = ParamsArg<R> &
  BodyArg<R> &
  QueryArg<R>;
export type RouteResult<R extends ApiRoute> = R extends { raw: true }
  ? ResponseLike
  : z.output<R["response"]>;

type NeedsArgs<R extends ApiRoute> = [ParamKeys<R["path"]>] extends [never]
  ? R extends { request: z.ZodType }
    ? true
    : false
  : true;

export type RouteFn<R extends ApiRoute> =
  NeedsArgs<R> extends true
    ? (args: RouteArgs<R>) => Promise<RouteResult<R>>
    : (args?: RouteArgs<R>) => Promise<RouteResult<R>>;

export type ApiClient = { [K in keyof ApiRoutes]: RouteFn<ApiRoutes[K]> };

type AnyArgs = {
  params?: Record<string, string>;
  body?: unknown;
  query?: Record<string, unknown>;
};

const SERVER_DOWN = ERROR_MESSAGES.network;

function buildUrl(baseUrl: string, path: string, args: AnyArgs): string {
  const filled = path.replace(/:([A-Za-z]+)/g, (_, key: string) => {
    const value = args.params?.[key];
    if (value === undefined)
      throw new ApiError(0, "invalid", `Missing path parameter ${key}`);
    return encodeURIComponent(value);
  });
  const parts: string[] = [];
  for (const [key, value] of Object.entries(args.query ?? {})) {
    if (value === undefined || value === null) continue;
    for (const v of Array.isArray(value) ? value : [value]) {
      parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
    }
  }
  return `${baseUrl.replace(/\/+$/, "")}${filled}${parts.length ? `?${parts.join("&")}` : ""}`;
}

const STATUS_CODES: Record<number, string> = {
  400: "invalid",
  401: "unauthorized",
  404: "not_found",
  409: "conflict",
  410: "migrated",
  413: "too_large",
  429: "rate_limited",
};

/** `Retry-After` in seconds (the API never sends the HTTP-date form). */
function retryAfter(res: ResponseLike): number | undefined {
  const value = res.headers.get("retry-after");
  if (value === null || !/^\d+$/.test(value.trim())) return undefined;
  return Number(value.trim());
}

async function errorFrom(res: ResponseLike): Promise<ApiError> {
  let body: unknown;
  try {
    body = JSON.parse(await res.text());
  } catch {
    body = undefined;
  }
  const retryAfterSeconds = retryAfter(res);
  const parsed = apiErrorBodySchema.safeParse(body);
  if (parsed.success) {
    const { code, message, serverTime } = parsed.data.error;
    return new ApiError(res.status, code, message, {
      retryAfterSeconds,
      serverTime,
    });
  }
  return new ApiError(
    res.status,
    STATUS_CODES[res.status] ?? "server",
    SERVER_DOWN,
    { retryAfterSeconds },
  );
}

async function call(
  route: ApiRoute,
  options: ApiClientOptions,
  args: AnyArgs = {},
): Promise<unknown> {
  const fetchImpl: FetchLike =
    options.fetch ??
    ((url, init) =>
      (globalThis as unknown as { fetch: FetchLike }).fetch(url, init));

  if (route.request) {
    const checked = route.request.safeParse(args.body);
    if (!checked.success) {
      throw new ApiError(
        0,
        "invalid",
        checked.error.issues[0]?.message ?? SCHEMA_MESSAGES.invalidRequest,
      );
    }
  }

  const url = buildUrl(options.baseUrl, route.path, args);
  const headers: Record<string, string> = { Accept: "application/json" };
  const token = options.getToken ? await options.getToken() : null;
  if (token) headers.Authorization = `Bearer ${token}`;
  const identity = options.getIdentity?.();
  if (identity) {
    headers[POCKET_ID_HEADER] = identity.pocketId;
    headers[DEVICE_ID_HEADER] = identity.deviceId;
  }
  let body: string | undefined;
  if (route.request) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(args.body);
  }

  let res: ResponseLike;
  try {
    res = await fetchImpl(
      url,
      body === undefined
        ? { method: route.method, headers }
        : { method: route.method, headers, body },
    );
  } catch {
    throw new ApiError(0, "network", SERVER_DOWN);
  }

  if (!res.ok) throw await errorFrom(res);
  if (route.raw) return res;

  let json: unknown;
  try {
    json = JSON.parse(await res.text());
  } catch {
    throw new ApiError(res.status, "bad_response", ERROR_MESSAGES.bad_response);
  }
  const parsed = route.response.safeParse(json);
  if (!parsed.success)
    throw new ApiError(res.status, "bad_response", ERROR_MESSAGES.bad_response);
  return parsed.data;
}

export function createApiClient(options: ApiClientOptions): ApiClient {
  const client: Record<string, (args?: AnyArgs) => Promise<unknown>> = {};
  for (const [name, route] of Object.entries(apiRoutes) as [
    string,
    ApiRoute,
  ][]) {
    client[name] = (args) => call(route, options, args);
  }
  return client as unknown as ApiClient;
}
