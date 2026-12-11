import { describe, expect, expectTypeOf, it } from "vitest";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { ApiError, createApiClient, type FetchLike } from "./client";
import { apiRoutes } from "./routes";

type Call = {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: string;
};

function fakeFetch(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
) {
  const calls: Call[] = [];
  const fetch: FetchLike = async (url, init) => {
    calls.push({ url, ...init });
    const text = typeof body === "string" ? body : JSON.stringify(body);
    return {
      status,
      ok: status >= 200 && status < 300,
      headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
      text: async () => text,
    };
  };
  return { fetch, calls };
}

const courses = W.lines.find((l) => l.id === X.lines.courses);

describe("createApiClient", () => {
  it("parses a valid response", async () => {
    const { fetch, calls } = fakeFetch(200, {
      lines: [courses],
      overrides: [],
    });
    const api = createApiClient({ baseUrl: "http://localhost:3000", fetch });
    const res = await api.linesList();
    expect(res.lines[0]?.name).toBe("Courses");
    expect(res.lines[0]?.amount).toBe(3500);
    expect(calls[0]?.url).toBe("http://localhost:3000/api/lines");
    expect(calls[0]?.method).toBe("GET");
  });

  it("throws bad_response on a malformed body", async () => {
    const { fetch } = fakeFetch(200, { lines: [{ id: "nope", name: 12 }] });
    const api = createApiClient({ baseUrl: "http://x", fetch });
    const err = await api.linesList().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 200, code: "bad_response" });
  });

  it("throws bad_response on a body that isn't JSON", async () => {
    const { fetch } = fakeFetch(200, "<html>oops</html>");
    const api = createApiClient({ baseUrl: "http://x", fetch });
    await expect(api.linesList()).rejects.toMatchObject({
      code: "bad_response",
    });
  });

  it("throws the server's error", async () => {
    const { fetch } = fakeFetch(404, {
      error: { code: "not_found", message: "Cet élément n’existe plus" },
    });
    const api = createApiClient({ baseUrl: "http://x", fetch });
    const err = await api.linesList().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({
      status: 404,
      code: "not_found",
      message: "Cet élément n’existe plus",
    });
  });

  it("falls back to a code from the status when the error body is unreadable", async () => {
    const { fetch } = fakeFetch(409, "");
    const api = createApiClient({ baseUrl: "http://x", fetch });
    await expect(api.linesList()).rejects.toMatchObject({
      status: 409,
      code: "conflict",
    });
  });

  it("turns a network failure into ApiError network", async () => {
    const fetch: FetchLike = async () => {
      throw new TypeError("fetch failed");
    };
    const api = createApiClient({ baseUrl: "http://x", fetch });
    await expect(api.linesList()).rejects.toMatchObject({
      status: 0,
      code: "network",
    });
  });

  it("sends no credentials: Accept only on a GET", async () => {
    const { fetch, calls } = fakeFetch(200, { lines: [], overrides: [] });
    const api = createApiClient({ baseUrl: "http://x", fetch });
    await api.linesList();
    expect(calls[0]?.headers).toEqual({ Accept: "application/json" });
  });

  it("fills path params, encodes the query and sends the JSON body", async () => {
    const { fetch, calls } = fakeFetch(200, {
      ...courses,
      name: "Courses bio",
    });
    const api = createApiClient({ baseUrl: "http://x/", fetch });
    const line = await api.linesPatch({
      params: { id: X.lines.courses },
      body: { name: "Courses bio" },
    });
    expect(line.name).toBe("Courses bio");
    expect(calls[0]?.url).toBe(`http://x/api/lines/${X.lines.courses}`);
    expect(calls[0]?.method).toBe("PATCH");
    expect(calls[0]?.headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(calls[0]?.body ?? "")).toEqual({ name: "Courses bio" });

    const list = fakeFetch(200, { transactions: [], nextCursor: null });
    const api2 = createApiClient({ baseUrl: "http://x", fetch: list.fetch });
    await api2.transactionsList({
      query: {
        month: "2026-12",
        q: "vétérinaire",
        min: 1290,
        unplanned: "true",
      },
    });
    expect(list.calls[0]?.url).toBe(
      "http://x/api/transactions?month=2026-12&q=v%C3%A9t%C3%A9rinaire&min=1290&unplanned=true",
    );
  });

  it("rejects an invalid request body before sending it", async () => {
    const { fetch, calls } = fakeFetch(200, {});
    const api = createApiClient({ baseUrl: "http://x", fetch });
    await expect(
      api.lineOverridesPut({
        params: { id: X.lines.loyer, month: "2027-01" },
        body: { amount: 1.5 },
      }),
    ).rejects.toMatchObject({ status: 0, code: "invalid" });
    await expect(
      api.groupsCreate({
        body: { name: "Maison", icon: "cottage", color: "rouge" } as never,
      }),
    ).rejects.toMatchObject({ message: "La requête est invalide." });
    expect(calls).toHaveLength(0);
  });

  it("returns the raw response for export.zip", async () => {
    const { fetch } = fakeFetch(200, "PK…");
    const api = createApiClient({ baseUrl: "http://x", fetch });
    const res = await api.exportZip();
    expect(await res.text()).toBe("PK…");
  });

  it("types each function from its route (checked by tsc)", async () => {
    const api = createApiClient({
      baseUrl: "http://x",
      fetch: fakeFetch(200, { ok: true }).fetch,
    });
    const typesOnly = async () => {
      // @ts-expect-error path params are required
      await api.linesPatch({ body: { name: "x" } });
      // @ts-expect-error the body is required
      await api.linesCreate();
      // @ts-expect-error unknown param name
      await api.lineOverridesPut({ params: { id: "x" }, body: { amount: 0 } });
      const params = { id: "x", month: "2027-01" };
      // @ts-expect-error amount is cents, a number
      await api.lineOverridesPut({ params, body: { amount: "0" } });
      const summary = await api.monthSummary({ params: { month: "2026-12" } });
      expectTypeOf(summary.figures.leftToSpend).toEqualTypeOf<number>();
      const zip = await api.exportZip();
      expectTypeOf(zip.text).toBeFunction();
    };
    expect(typeof typesOnly).toBe("function");
    expect(await api.linesDelete({ params: { id: "x" } })).toEqual({
      ok: true,
    });
  });

  describe("local-first: sessions and the relay's errors", () => {
    it("sends Authorization: Bearer when getToken gives a token, nothing otherwise", async () => {
      const { fetch, calls } = fakeFetch(200, { lines: [], overrides: [] });
      let token: string | null = "tok_123";
      const api = createApiClient({
        baseUrl: "http://x",
        fetch,
        getToken: async () => token,
      });
      await api.linesList();
      expect(calls[0]?.headers).toEqual({
        Accept: "application/json",
        Authorization: "Bearer tok_123",
      });
      token = null;
      await api.linesList();
      expect(calls[1]?.headers).toEqual({ Accept: "application/json" });
    });

    it("falls back to the new codes from the status", async () => {
      for (const [status, code] of [
        [401, "unauthorized"],
        [410, "migrated"],
        [413, "too_large"],
        [429, "rate_limited"],
      ] as const) {
        const { fetch } = fakeFetch(status, "");
        const api = createApiClient({ baseUrl: "http://x", fetch });
        await expect(api.linesList()).rejects.toMatchObject({ status, code });
      }
    });

    it("reads Retry-After on a 429 and the server's time on a clock_skew", async () => {
      const limited = fakeFetch(
        429,
        { error: { code: "rate_limited", message: "Trop d’essais." } },
        { "retry-after": "120" },
      );
      const err = await createApiClient({
        baseUrl: "http://x",
        fetch: limited.fetch,
      })
        .linesList()
        .catch((e: unknown) => e);
      expect(err).toMatchObject({
        code: "rate_limited",
        retryAfterSeconds: 120,
      });

      const skew = fakeFetch(409, {
        error: {
          code: "clock_skew",
          message: "La requête est invalide.",
          serverTime: "2026-12-12T10:00:00.000Z",
        },
      });
      const err2 = await createApiClient({
        baseUrl: "http://x",
        fetch: skew.fetch,
      })
        .linesList()
        .catch((e: unknown) => e);
      expect(err2).toMatchObject({
        code: "clock_skew",
        serverTime: "2026-12-12T10:00:00.000Z",
      });
    });
  });

  it("has one function per route", () => {
    const api = createApiClient({
      baseUrl: "http://x",
      fetch: fakeFetch(200, {}).fetch,
    });
    for (const name of Object.keys(apiRoutes)) {
      expect(typeof (api as Record<string, unknown>)[name]).toBe("function");
    }
  });
});
