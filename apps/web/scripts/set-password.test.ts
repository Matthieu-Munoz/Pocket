import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { verifyPassword } from "../src/server/auth/password";

const run = promisify(execFile);
const script = fileURLToPath(new URL("./set-password.ts", import.meta.url));

function setPassword(args: string[], password: string) {
  const child = run(process.execPath, [
    "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
    script,
    ...args,
  ]);
  child.child.stdin?.end(`${password}\n`);
  return child;
}

/** What `next dev` would put in process.env from this folder's env files. */
function loadWithNext(dir: string): Record<string, string | undefined> {
  const fromWeb = createRequire(import.meta.url);
  const fromNext = createRequire(fromWeb.resolve("next/package.json"));
  const { loadEnvConfig } = fromNext("@next/env") as {
    loadEnvConfig(
      dir: string,
      dev: boolean,
      log: { info(): void; error(): void },
      forceReload: boolean,
    ): { parsedEnv?: Record<string, string> };
  };
  // Under NODE_ENV=test Next skips .env.local; load it as `next dev` does.
  const saved = { ...process.env };
  Object.assign(process.env, { NODE_ENV: "development" });
  try {
    const quiet = { info: () => {}, error: () => {} };
    return { ...loadEnvConfig(dir, true, quiet, true).parsedEnv };
  } finally {
    process.env = saved;
  }
}

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "pocket-set-password-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("auth:set-password", () => {
  it("writes a hash that Next.js reads back intact, keeping other lines", async () => {
    const file = join(dir, ".env.local");
    await writeFile(
      file,
      "DATABASE_URL=postgres://x\nPOCKET_PASSWORD_HASH=old\nWEB_PORT=3001",
    );
    await setPassword(["--file", file], 'pa$$word "quoted"');

    const text = await readFile(file, "utf8");
    expect(text.match(/POCKET_PASSWORD_HASH=/g)).toHaveLength(1);
    expect(text).toContain("DATABASE_URL=postgres://x\n");
    expect(text).toContain("WEB_PORT=3001");
    expect((await stat(file)).mode & 0o777).toBe(0o600);

    const env = loadWithNext(dir);
    const hash = env.POCKET_PASSWORD_HASH ?? "";
    expect(hash).toMatch(/^scrypt\$32768\$8\$1\$/);
    expect(await verifyPassword('pa$$word "quoted"', hash)).toBe(true);
  });

  it("appends to a file without the variable, creating it if needed", async () => {
    const file = join(dir, ".env.local");
    await setPassword(["--file", file], "first");
    await setPassword(["--file", file], "second");
    const hash = loadWithNext(dir).POCKET_PASSWORD_HASH ?? "";
    expect(await verifyPassword("second", hash)).toBe(true);
    expect(await verifyPassword("first", hash)).toBe(false);
  });

  it("--print writes nothing and prints the line", async () => {
    const { stdout } = await setPassword(["--print"], "secret");
    expect(stdout).toMatch(
      /^POCKET_PASSWORD_HASH="scrypt\\\$32768\\\$8\\\$1\\\$[\w-]+\\\$[\w-]+"\n$/,
    );
  });

  it("refuses an empty password", async () => {
    await expect(
      setPassword(["--file", join(dir, ".env.local")], ""),
    ).rejects.toMatchObject({ code: 1 });
  });
});
