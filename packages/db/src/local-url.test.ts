import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { isLocalDatabase } from "./local-url";

describe("isLocalDatabase", () => {
  it.each([
    "postgres://pocket:pocket@localhost:54329/pocket",
    "postgresql://pocket@127.0.0.1/pocket",
    "postgres://pocket@[::1]:5432/pocket",
    "postgres://pocket@LOCALHOST/pocket",
  ])("takes this machine: %s", (url) => {
    expect(isLocalDatabase(url)).toBe(true);
  });

  it.each([
    "postgres://pocket@db:5432/pocket",
    "postgres://pocket@db.example.org/pocket",
    "postgres://pocket@localhost.example.org/pocket",
    "postgres://pocket@localhost,db.example.org/pocket",
    "postgres://localhost@db.example.org/pocket",
    "postgres:///pocket",
    "not a url",
    "",
  ])("takes nothing else: %s", (url) => {
    expect(isLocalDatabase(url)).toBe(false);
  });
});

it("the seed stops before connecting when DATABASE_URL names another machine", async () => {
  const seed = fileURLToPath(new URL("./seed.ts", import.meta.url));
  const tsx = fileURLToPath(
    new URL("../node_modules/.bin/tsx", import.meta.url),
  );
  const run = promisify(execFile)(tsx, [seed], {
    env: {
      ...process.env,
      DATABASE_URL: "postgres://pocket:hidden@db.example.org/pocket",
    },
    timeout: 20_000,
  });
  const error = await run.then(
    () => null,
    (e: { code: number; stderr: string }) => e,
  );
  expect(error?.code).toBe(1);
  expect(error?.stderr).toContain("db.example.org");
  expect(error?.stderr).not.toContain("hidden");
}, 30_000);
