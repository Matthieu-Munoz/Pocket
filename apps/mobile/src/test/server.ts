// The server's own routes and a real Postgres under the phone's code, in
// Node: what the relay answers here is what it answers in production. The
// test database is `scripts/swarm/test-db.sh up`'s, as for the web's tests.
import { apiRoutes, createApiClient, type Id } from "@pocket/shared";
import { vi } from "vitest";

const here = (path: string) =>
  decodeURIComponent(new URL(path, import.meta.url).pathname);
const WEB = here("../../../web/src/");
const DB = here("../../../../packages/db/src/");
// Not typed through: this package's `@/` isn't the web app's.
const load = <T>(path: string): Promise<T> => import(/* @vite-ignore */ path);

export const ORIGIN = "http://localhost:3999";

type Handler = (
  request: Request,
  context: { params: Promise<Record<string, string>> },
) => Promise<Response>;

export type Account = { userId: Id; pocketId: Id; email: string };
export type Session = { deviceId: Id | null; token: string };

/** What stands between a request and its answer: `cut` before it goes, `lost` once it is done, or another answer. */
export type Fault = "cut" | "lost" | Response | null | undefined;

export async function startServer() {
  const { createTestDb } = await load<{
    createTestDb(): Promise<{
      db: unknown;
      url: string;
      drop(): Promise<void>;
    }>;
  }>(`${DB}testing.ts`);
  const test = await createTestDb();
  // The relay's own log, and the store's.
  for (const line of ["log", "info", "warn"] as const)
    vi.spyOn(console, line).mockImplementation(() => {});
  // `getDb()` and the session checks open their own pools on it.
  vi.stubEnv("DATABASE_URL", test.url);
  const { createTestAccount } = await load<{
    createTestAccount(
      db: unknown,
      options: object,
    ): Promise<Account & Session & { deviceId: Id | null }>;
  }>(`${WEB}server/auth/testing.ts`);
  const { addDevice } = await load<{
    addDevice(
      db: unknown,
      account: Account,
      platform: string,
      label: string,
    ): Promise<{ deviceId: Id; token: string }>;
  }>(`${WEB}server/relay/testing.ts`);

  const { createSession } = await load<{
    createSession(
      db: unknown,
      userId: Id,
      client: string,
    ): Promise<{ token: string }>;
  }>(`${WEB}server/auth/sessions.ts`);

  const limits = await Promise.all([
    load<{ resetUserBuckets(): void }>(`${WEB}server/rate/user-bucket.ts`),
    load<{ resetRelayRate(): void }>(`${WEB}server/relay/rate.ts`),
  ]);

  const routes = await Promise.all(
    Object.entries(apiRoutes)
      .filter(([, r]) =>
        /^\/api\/(me|devices|pocket|sync|keys|pairings|auth|legacy)(\/|$)/.test(
          r.path,
        ),
      )
      .map(async ([name, r]) => ({
        name,
        method: r.method,
        pattern: new RegExp(`^${r.path.replace(":id", "([^/]+)")}$`),
        handler: await load<Record<string, Handler>>(
          `${WEB}app${r.path.replace(":id", "[id]")}/route.ts`,
        ).then(
          (m) => m[r.method],
          () => undefined,
        ),
      })),
  );

  const server = {
    /** Every request, `name status`, in order. */
    log: [] as string[],
    fault: null as ((name: string, body: string) => Fault) | null,

    async fetch(url: string | URL | Request, init: RequestInit = {}) {
      const { pathname } = new URL(String(url));
      const method = init.method ?? "GET";
      const route = routes.find(
        (r) => r.method === method && r.pattern.test(pathname),
      );
      if (!route?.handler) throw new Error(`no route ${method} ${pathname}`);
      const fault = server.fault?.(route.name, String(init.body ?? ""));
      if (fault === "cut") {
        server.log.push(`${route.name} cut`);
        throw new TypeError("Network request failed");
      }
      if (fault instanceof Response) {
        server.log.push(`${route.name} ${fault.status}`);
        return fault;
      }
      const id = route.pattern.exec(pathname)?.[1];
      const { signal: _, ...rest } = init;
      const answer = await route.handler(new Request(String(url), rest), {
        params: Promise.resolve(id ? { id } : ({} as Record<string, string>)),
      });
      server.log.push(`${route.name} ${answer.status}`);
      if (fault === "lost") throw new TypeError("Network request failed");
      const headers = new Headers(answer.headers);
      headers.set("Date", new Date().toUTCString());
      return new Response(await answer.text(), {
        status: answer.status,
        headers,
      });
    },

    /** A user with an empty Pocket, signed in on a phone not registered yet. */
    account: () =>
      createTestAccount(test.db, { client: "mobile" }) as Promise<
        Account & Session
      >,

    /** The account signed in once more, on a phone not registered yet. */
    async session(account: Account): Promise<Account & Session> {
      const { token } = await createSession(test.db, account.userId, "mobile");
      return { ...account, deviceId: null, token };
    },

    /** Another device of the account, with its own session and client. */
    async device(account: Account, platform: "android" | "web", label: string) {
      const { deviceId, token } = await addDevice(
        test.db,
        account,
        platform,
        label,
      );
      const api = createApiClient({
        baseUrl: ORIGIN,
        fetch: server.fetch as never,
        getToken: () => token,
      });
      return { deviceId, token, api };
    },

    /** As after a quiet minute: no request counts any more. */
    calm() {
      limits[0].resetUserBuckets();
      limits[1].resetRelayRate();
    },

    /** Runs a statement on the server's database (what an older server left). */
    sql: (statement: string) =>
      (
        test.db as { $client: { unsafe(s: string): Promise<unknown[]> } }
      ).$client.unsafe(statement),

    async stop() {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      await test.drop();
    },
  };
  return server;
}

export type Server = Awaited<ReturnType<typeof startServer>>;

export const refusal = (status: number, code: string): Response =>
  Response.json({ error: { code, message: code } }, { status });
