// Runs the Playwright E2E suite (playwright.config.ts) against a production
// build of the app.
//
//   pnpm --filter @pocket/web e2e [--dev] [playwright args]
//
// Needs the shared test Postgres (scripts/swarm/test-db.sh up). Builds the
// app first through turbo (POCKET_E2E=1: a build that keeps the dev-only
// /kit), so an unchanged tree reuses the last E2E build. Then makes the run's
// worlds, the `empty` and `seeded` template databases (e2e/world.ts), runs
// Playwright, where every spec file gets its own copy of its world and its
// own `next start`, and drops every database of the run at the end.
//
// `--dev` runs `next dev` instead, one file at a time, for debugging: no
// build, every route compiled on its first hit, the dev overlay on.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { rm } from "node:fs/promises";
import { registerHooks } from "node:module";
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

const { adminUrl, createTestDb, dropTestDbs } = await import(
  "@pocket/db/testing"
);

const cwd = fileURLToPath(new URL("..", import.meta.url));

function run(
  command: string,
  args: string[],
  env: Record<string, string> = {},
  stdio: "inherit" | "ignore-stdout" = "inherit",
): Promise<number> {
  return new Promise<number>((resolve) => {
    const child = spawn(command, args, {
      cwd,
      stdio: stdio === "inherit" ? "inherit" : ["ignore", "ignore", "inherit"],
      env: { ...process.env, ...env },
    });
    child.on("exit", (exitCode, signal) =>
      resolve(exitCode ?? (signal ? 1 : 0)),
    );
    child.on("error", () => resolve(1));
  });
}

const args = process.argv.slice(2);
const dev = args.includes("--dev") || process.env.E2E_DEV === "1";

if (!dev) {
  const built = await run(
    "pnpm",
    [
      "exec",
      "turbo",
      "run",
      "build",
      "--filter=@pocket/web",
      "--output-logs=errors-only",
    ],
    // The E2E build keeps the dev-only /kit (src/app/kit/page.tsx); turbo
    // caches it apart from pnpm build's.
    { POCKET_E2E: "1" },
  );
  if (built !== 0) process.exit(built);
  // What `next start` caches while it serves stays in the build's folder, so
  // turbo may restore it with a build, or leave another commit's under it.
  await rm(`${cwd}.next/server/route-cache`, { recursive: true, force: true });
}

// Every database of the run is named pocket_e2e_<run>_… (e2e/world.ts).
const runId = `${process.pid}_${randomBytes(3).toString("hex")}`;
const prefix = `pocket_e2e_${runId}_`;

async function makeWorlds(): Promise<void> {
  const empty = await createTestDb({ name: `${prefix}empty` });
  await empty.close();
  const seeded = await createTestDb({
    name: `${prefix}seeded`,
    template: empty.name,
  });
  await seeded.close();
  const exit = await run(
    "pnpm",
    ["--filter", "@pocket/db", "--silent", "seed"],
    { DATABASE_URL: seeded.url },
    "ignore-stdout",
  );
  if (exit !== 0) throw new Error(`pnpm db:seed exited with ${exit}`);
}

let status = 1;
try {
  const ready = await makeWorlds().then(
    () => true,
    (error) => {
      process.stderr.write(
        `e2e: cannot make the test databases (${String(error)}).\n` +
          "Start the test Postgres with scripts/swarm/test-db.sh up.\n",
      );
      return false;
    },
  );
  if (ready)
    status = await run(
      "pnpm",
      ["exec", "playwright", "test", ...args.filter((arg) => arg !== "--dev")],
      {
        E2E_RUN_ID: runId,
        E2E_ADMIN_URL: adminUrl(),
        ...(dev ? { E2E_DEV: "1" } : {}),
      },
    );
} finally {
  await dropTestDbs(prefix).catch(() => {});
}
process.exit(status);
