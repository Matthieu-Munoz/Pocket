// GET health (roadmap §2.4): 200 with the database up, 503 `degraded` when it
// doesn't answer; at request time like every route (serviceRoute).
import { healthSchema } from "@pocket/shared";
import { connection } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ down: false }));
vi.mock("@/server/db", () => ({
  getDb: () => ({
    execute: async () => {
      if (state.down) throw new Error("connect ECONNREFUSED");
      return [{ "?column?": 1 }];
    },
  }),
}));

beforeEach(() => {
  state.down = false;
  vi.mocked(connection).mockClear();
});

describe("GET health", () => {
  it("answers 200 ok with the version and the time, at request time", async () => {
    const { GET } = await import("./route");
    const res = await GET(new Request("http://localhost:3000/api/health"));
    expect(res.status).toBe(200);
    const body = healthSchema.parse(await res.json());
    expect(body).toMatchObject({ status: "ok", db: "ok" });
    expect(connection).toHaveBeenCalled();
  });

  it("answers 503 degraded when the database is down", async () => {
    state.down = true;
    const { GET } = await import("./route");
    const res = await GET(new Request("http://localhost:3000/api/health"));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ status: "degraded", db: "down" });
  });
});
