// Runs the Playwright E2E suite against `next dev` and a throwaway database.
//
//   pnpm --filter @pocket/web e2e [playwright args]
//
// Needs the shared test Postgres (scripts/swarm/test-db.sh up). Runs
// `playwright test` twice at the same time, each pass on a fresh migrated
// database and a free port (DATABASE_URL and E2E_PORT override
// apps/web/.env.local), dropping the database afterwards: every spec but
// Home's, from an empty database; and Home's, on the seeded example world
// with POCKET_TODAY=2026-12-10.
import { spawn } from "node:child_process";
import { registerHooks } from "node:module";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";

// Node runs this file with type stripping, which resolves only full paths;
// the workspace packages use extensionless and directory imports (bundler
// style). Retry those with `.ts` and `/index.ts`.
registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      const relative = specifier.startsWith(".") || specifier.startsWith("/");
      const code = (error as { code?: string }).code;
      if (
        !relative ||
        (code !== "ERR_MODULE_NOT_FOUND" &&
          code !== "ERR_UNSUPPORTED_DIR_IMPORT")
      ) {
        throw error;
      }
      for (const suffix of [".ts", "/index.ts"]) {
        try {
          return nextResolve(`${specifier}${suffix}`, context);
        } catch {}
      }
      throw error;
    }
  },
});

const { createTestDb } = await import("@pocket/db/testing");

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

const cwd = fileURLToPath(new URL("..", import.meta.url));

function run(
  command: string,
  args: string[],
  env: Record<string, string>,
): Promise<number> {
  return new Promise<number>((resolve) => {
    const child = spawn(command, args, {
      cwd,
      stdio: "inherit",
      env: { ...process.env, ...env },
    });
    child.on("exit", (exitCode, signal) =>
      resolve(exitCode ?? (signal ? 1 : 0)),
    );
    child.on("error", () => resolve(1));
  });
}

async function withTestDb(
  body: (url: string) => Promise<number>,
): Promise<number> {
  let testDb: Awaited<ReturnType<typeof createTestDb>>;
  try {
    testDb = await createTestDb();
  } catch (error) {
    process.stderr.write(
      `e2e: cannot create the test database (${String(error)}).\n` +
        "Start the test Postgres with scripts/swarm/test-db.sh up.\n",
    );
    return 1;
  }
  try {
    return await body(testDb.url);
  } finally {
    await testDb.drop();
  }
}

// Arguments go to both passes; a filter that matches nothing in one pass
// leaves it empty, which is not a failure.
const playwright = [
  "exec",
  "playwright",
  "test",
  "--pass-with-no-tests",
  ...process.argv.slice(2),
];

// The two passes run at the same time, each on its own database and port.
// `next dev` allows one server per output folder, so Home's pass builds into
// its own (E2E_DIST_DIR, read by next.config.ts).
const [first, home] = await Promise.all([
  // Pass 1: the specs that start from an empty database (Premiers pas) and
  // those that run on the plan it leaves.
  withTestDb(async (url) =>
    run("pnpm", playwright, {
      DATABASE_URL: url,
      E2E_PORT: String(await freePort()),
    }),
  ),
  // Pass 2: Home's golden figures, on the example world seeded fresh and the
  // clock pinned to its Thursday 10 December 2026 (`E2E_HOME` picks the
  // project).
  withTestDb(async (url) => {
    const seeded = await run(
      "pnpm",
      ["--filter", "@pocket/db", "--silent", "seed"],
      { DATABASE_URL: url },
    );
    if (seeded !== 0) return seeded;
    return run("pnpm", playwright, {
      DATABASE_URL: url,
      E2E_PORT: String(await freePort()),
      E2E_HOME: "1",
      E2E_DIST_DIR: ".next/e2e-home",
      POCKET_TODAY: "2026-12-10",
    });
  }),
]);

process.exit(first !== 0 ? first : home);
