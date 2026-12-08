// Runs the Playwright E2E suite against `next dev` and a throwaway database.
//
//   pnpm --filter @pocket/web e2e [playwright args]
//
// Needs the shared test Postgres (scripts/swarm/test-db.sh up). Creates a fresh
// migrated database, picks a free port, runs `playwright test` with
// DATABASE_URL and E2E_PORT set (they override apps/web/.env.local), and
// drops the database afterwards.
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

let testDb: Awaited<ReturnType<typeof createTestDb>>;
try {
  testDb = await createTestDb();
} catch (error) {
  process.stderr.write(
    `e2e: cannot create the test database (${String(error)}).\n` +
      "Start the test Postgres with scripts/swarm/test-db.sh up.\n",
  );
  process.exit(1);
}

let code = 1;
try {
  const port = await freePort();
  const cwd = fileURLToPath(new URL("..", import.meta.url));
  code = await new Promise<number>((resolve) => {
    const child = spawn(
      "pnpm",
      ["exec", "playwright", "test", ...process.argv.slice(2)],
      {
        cwd,
        stdio: "inherit",
        env: {
          ...process.env,
          DATABASE_URL: testDb.url,
          E2E_PORT: String(port),
        },
      },
    );
    child.on("exit", (exitCode, signal) =>
      resolve(exitCode ?? (signal ? 1 : 0)),
    );
    child.on("error", () => resolve(1));
  });
} finally {
  await testDb.drop();
}
process.exit(code);
