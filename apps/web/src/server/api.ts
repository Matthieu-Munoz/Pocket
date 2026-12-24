// Service errors and request parsing for the /api route handlers.
//
// Services (`server/services/*`) throw `ServiceError`s; route handlers are
//
//   export const PATCH = serviceRoute(async (request, ctx: RouteContext<"/api/lines/[id]">) => {
//     const id = idParam((await ctx.params).id);
//     const patch = await parseJson(request, linePatchSchema);
//     return json(await patchLine(getDb(), id, patch), lineSchema);
//   });
//
// serviceRoute answers a thrown ServiceError with `{ error: { code, message } }`.
// Next's own control-flow errors are rethrown; anything else is a bug, answered
// with the generic 500 (`serverError`) and logged without its message.
// Unless the legacy routes are opened (`POCKET_LEGACY_READ_ONLY=0`,
// local-first design §11.2), every write answers 410 `migrated` first and
// every read needs the legacy owner's session (server/legacy/read-only.ts).
import "server-only";
import { type Db, type schema, sql } from "@pocket/db";
import {
  type ApiErrorBody,
  ERROR_MESSAGES,
  type Id,
  idSchema,
  type MonthKey,
  monthKeySchema,
  SCHEMA_MESSAGES,
  type Timestamp,
} from "@pocket/shared";
import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import type { z } from "zod";
import { bodyExceeds, tooLarge } from "@/server/auth/request";
import { refusedLegacyRequest } from "@/server/legacy/read-only";

type SQL = ReturnType<typeof sql>;

/** `{ error: { code, message } }` with the given status. */
export function apiError(
  status: number,
  code: string,
  message: string,
): Response {
  const body: ApiErrorBody = { error: { code, message } };
  return Response.json(body, { status });
}

export type ServiceErrorCode = "invalid" | "not_found" | "conflict";

export class ServiceError extends Error {
  readonly status: number;
  readonly code: ServiceErrorCode;

  constructor(status: number, code: ServiceErrorCode, message: string) {
    super(message);
    this.name = "ServiceError";
    this.status = status;
    this.code = code;
  }
}

/** 404: _Cet élément n’existe plus_. */
export function notFound(): ServiceError {
  return new ServiceError(404, "not_found", ERROR_MESSAGES.not_found);
}

/** 409 with a message from `CONFLICT_MESSAGES`. */
export function conflict(message: string): ServiceError {
  return new ServiceError(409, "conflict", message);
}

/** 400 with a message from 09-content § Errors. */
export function invalid(message: string): ServiceError {
  return new ServiceError(400, "invalid", message);
}

/** The error's name and the database's code, never its message (see serverError). */
function failureLine(error: unknown): string {
  const name = error instanceof Error ? error.name : typeof error;
  const code = pgCode(error);
  const frames =
    error instanceof Error && error.stack
      ? error.stack
          .split("\n")
          .filter((line) => /^\s+at /.test(line))
          .slice(0, 8)
          .join("\n")
      : "";
  return `[api] unexpected ${name}${code ? ` code=${code}` : ""}${frames ? `\n${frames}` : ""}`;
}

/**
 * A bug or an outage (Phase 7 security pass): the generic 500 body
 * (`server`, _Pocket ne répond pas_), and one log line with the error's name,
 * its database code and its stack frames. Never the message or the cause:
 * Drizzle's message carries the query and its params (an email, a figure, a
 * blob), and Next would log it whole. Next's own control-flow errors
 * (`notFound()`, a prerender bailout) are rethrown first.
 */
export function serverError(error: unknown): Response {
  unstable_rethrow(error);
  console.error(failureLine(error));
  return apiError(500, "server", ERROR_MESSAGES.server);
}

/** Malformed JSON, or a failure with no issue: only a broken client sends these (R35). */
const MALFORMED = SCHEMA_MESSAGES.invalidRequest;

/** `schema.parse(value)`, failing with a 400 carrying the first issue's message. */
export function validate<S extends z.ZodType>(
  schema: S,
  value: unknown,
): z.output<S> {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw invalid(parsed.error.issues[0]?.message ?? MALFORMED);
  }
  return parsed.data;
}

/** The JSON body, parsed with `schema`. Malformed JSON or a failing body: ServiceError(400, "invalid"). */
export async function parseJson<S extends z.ZodType>(
  request: Request,
  schema: S,
): Promise<z.output<S>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw invalid(MALFORMED);
  }
  return validate(schema, body);
}

/** The query string (`?archived=true`), parsed with `schema`. A repeated key (`?lineId=a&lineId=b`) is a list. */
export async function parseQuery<S extends z.ZodType>(
  request: Request,
  schema: S,
): Promise<z.output<S>> {
  const params = new URL(request.url).searchParams;
  const query: Record<string, string | string[]> = {};
  for (const key of new Set(params.keys())) {
    const values = params.getAll(key);
    query[key] = values.length > 1 ? values : (values[0] ?? "");
  }
  return validate(schema, query);
}

/** A path id. One that isn't even a UUID can't exist: 404. */
export function idParam(value: string): Id {
  const parsed = idSchema.safeParse(value);
  if (!parsed.success) throw notFound();
  return parsed.data;
}

/** A path month (`2027-01`). */
export function monthParam(value: string): MonthKey {
  return validate(monthKeySchema, value);
}

/**
 * Answers `data` after parsing it with the route's response schema, so a
 * response never leaves the server in a shape the clients would reject.
 */
export function json<S extends z.ZodType>(
  data: z.input<S>,
  schema: S,
  status = 200,
): Response {
  return Response.json(schema.parse(data), { status });
}

/** The route context argument: optional when the handler doesn't use it. */
type ContextArg<Ctx> = unknown extends Ctx ? [context?: Ctx] : [context: Ctx];

/**
 * Wraps a route handler: it always runs at request time, a thrown
 * ServiceError becomes its `{ error }` response and anything else the
 * generic 500 (`serverError`). `connection()` matters with
 * `cacheComponents`: a GET that never reads the request (tags, settings,
 * setup) would otherwise be prerendered by `next build`, which has no
 * database (the production image fails to build). While the legacy routes
 * are read-only, a write is refused with 410 `migrated` and a read needs the
 * legacy owner's session (`refusedLegacyRequest`), unless `legacyReadOnly:
 * "own"` says the route applies its own rule (POST sync) or `"public"` says
 * it isn't a legacy route (health, app/release). A body over 1 MB gets 413
 * `too_large` (as withViewer), and no answer is stored by a cache.
 */
export function serviceRoute<Req extends Request = Request, Ctx = unknown>(
  handler: (request: Req, context: Ctx) => Response | Promise<Response>,
  opts: { legacyReadOnly?: "refuse" | "own" | "public" } = {},
): (request: Req, ...context: ContextArg<Ctx>) => Promise<Response> {
  const answer = async (request: Req, context: Ctx): Promise<Response> => {
    if (opts.legacyReadOnly !== "own" && opts.legacyReadOnly !== "public") {
      const refused = await refusedLegacyRequest(request);
      if (refused) return refused;
    }
    if (await bodyExceeds(request)) return tooLarge();
    try {
      return await handler(request, context);
    } catch (error) {
      if (error instanceof ServiceError) {
        return apiError(error.status, error.code, error.message);
      }
      return serverError(error);
    }
  };
  return async (request, ...context) => {
    await connection();
    const response = await answer(request, context[0] as Ctx);
    if (!response.headers.has("Cache-Control")) {
      response.headers.set("Cache-Control", "no-store");
    }
    return response;
  };
}

// ---- for services ----

/** A database handle or an open transaction: services' inner helpers take either. */
export type DbOrTx = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

/** The server time as a timestamp (`archivedAt`, `setupDoneAt`). */
export const nowIso = (): Timestamp => new Date().toISOString();

/** The Postgres error code of a failed query (drizzle wraps the driver's error in `cause`). */
export function pgCode(error: unknown): string | undefined {
  for (
    let e = error;
    e && typeof e === "object";
    e = (e as { cause?: unknown }).cause
  ) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === "string") return code;
  }
  return undefined;
}

/** A write that pointed at a row that doesn't exist (or no longer does): 23503. */
export function isForeignKeyViolation(error: unknown): boolean {
  return pgCode(error) === "23503";
}

type Sortable =
  | typeof schema.accounts
  | typeof schema.pots
  | typeof schema.groups
  | typeof schema.lines;

/** Where a create without `sortOrder` goes: last in its scope (max + 1, archived rows included). */
export async function nextSortOrder(
  db: DbOrTx,
  table: Sortable,
  scope?: SQL,
): Promise<number> {
  const rows = await db.execute<{ next: number }>(
    sql`select coalesce(max(${table.sortOrder}) + 1, 0)::int as next from ${table}${
      scope ? sql` where ${scope}` : sql``
    }`,
  );
  return Number(rows[0]?.next ?? 0);
}

/** `archived: true` lists only archived rows; the default only active ones. */
export function archivedFilter(
  table: Sortable,
  archived: boolean | undefined,
): SQL {
  return archived
    ? sql`${table.archivedAt} is not null`
    : sql`${table.archivedAt} is null`;
}

/** List order everywhere: `sortOrder`, then `createdAt`. */
export const listOrder = (table: Sortable) => [
  table.sortOrder,
  table.createdAt,
  table.id,
];
