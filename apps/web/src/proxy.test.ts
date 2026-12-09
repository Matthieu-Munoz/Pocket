import { afterEach, describe, expect, it } from "vitest";
import { config, proxyDb } from "./proxy";

const global = globalThis as unknown as { db?: unknown };
const saved = process.env.DATABASE_URL;

afterEach(() => {
  process.env.DATABASE_URL = saved;
  delete global.db;
});

describe("proxy", () => {
  it("runs only for /add with ?edit=", () => {
    expect(config.matcher).toEqual([
      { source: "/add", has: [{ type: "query", key: "edit" }] },
    ]);
  });

  it("says which variable is missing", () => {
    delete process.env.DATABASE_URL;
    expect(() => proxyDb()).toThrow(
      "Missing environment variable DATABASE_URL",
    );
  });

  it("shares the app's one pool (getDb's globalThis.db)", () => {
    const pool = { pool: true };
    global.db = pool;
    expect(proxyDb()).toBe(pool);
    delete global.db;
    process.env.DATABASE_URL = "postgres://u:p@127.0.0.1:1/x";
    const made = proxyDb();
    expect(global.db).toBe(made);
  });
});
