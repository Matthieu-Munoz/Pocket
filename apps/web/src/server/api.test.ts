// The service-error and request-parsing helpers every Phase 1 route uses.
import {
  ERROR_MESSAGES,
  lineCreateSchema,
  linesListQuerySchema,
  newId,
  REQUEST_BODY_MAX_BYTES,
  transactionsListQuerySchema,
} from "@pocket/shared";
import { connection } from "next/server";
import { describe, expect, it, vi } from "vitest";
import {
  conflict,
  invalid,
  json,
  notFound,
  parseJson,
  parseQuery,
  ServiceError,
  serviceRoute,
} from "./api";

const URL_BASE = "http://localhost:3000/api/lines";

function post(body: string | object) {
  return new Request(URL_BASE, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const weeklyBill = {
  groupId: newId(),
  name: "Loyer",
  kind: "bill",
  amount: 80000,
  frequency: "weekly",
  anchorMonth: null,
  dueDay: 5,
  startMonth: "2026-12",
};

const createLine = serviceRoute(async (request) =>
  Response.json(await parseJson(request, lineCreateSchema)),
);

describe("parseJson", () => {
  it("a body failing its schema: 400 invalid with the first issue's French message", async () => {
    const res = await createLine(post(weeklyBill));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: {
        code: "invalid",
        message: "Seule une dépense au fil du mois peut se prévoir par semaine",
      },
    });
  });

  it("throws a ServiceError(400, invalid)", async () => {
    const error = await parseJson(post(weeklyBill), lineCreateSchema).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(ServiceError);
    expect(error).toMatchObject({ status: 400, code: "invalid" });
  });

  it("malformed JSON: 400 invalid, La requête est invalide. (R35)", async () => {
    const res = await createLine(post("{not json"));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toEqual({
      code: "invalid",
      message: "La requête est invalide.",
    });
  });

  it("a valid body comes back parsed, defaults applied", async () => {
    const res = await createLine(post({ ...weeklyBill, kind: "spending" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      kind: "spending",
      automatic: false,
      potId: null,
    });
  });
});

describe("parseQuery", () => {
  it("parses the query string with the schema", async () => {
    const q = await parseQuery(
      new Request(`${URL_BASE}?archived=true`),
      linesListQuerySchema,
    );
    expect(q).toEqual({ archived: true });
    expect(
      await parseQuery(new Request(URL_BASE), linesListQuerySchema),
    ).toEqual({});
  });

  it("a repeated key is a list (filters with several values)", async () => {
    const a = "00000000-0000-4000-8000-000000000001";
    const b = "00000000-0000-4000-8000-000000000002";
    expect(
      await parseQuery(
        new Request(`${URL_BASE}?lineId=${a}&lineId=${b}&month=2026-12`),
        transactionsListQuerySchema,
      ),
    ).toMatchObject({ lineId: [a, b], month: "2026-12" });
    expect(
      await parseQuery(
        new Request(`${URL_BASE}?lineId=${a}`),
        transactionsListQuerySchema,
      ),
    ).toMatchObject({ lineId: [a] });
  });

  it("a bad value: ServiceError(400, invalid), in French", async () => {
    const error = await parseQuery(
      new Request(`${URL_BASE}?archived=maybe`),
      linesListQuerySchema,
    ).catch((e: unknown) => e);
    expect(error).toMatchObject({
      status: 400,
      code: "invalid",
      message: "La requête est invalide.",
    });
  });
});

describe("serviceRoute", () => {
  it("runs the handler with no credentials at all", async () => {
    const handler = vi.fn(async () => Response.json({ ok: true }));
    const res = await serviceRoute(handler)(new Request(URL_BASE));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(handler).toHaveBeenCalledOnce();
  });

  it("always runs at request time: connection() before the handler, so next build never prerenders a GET", async () => {
    vi.mocked(connection).mockClear();
    const order: string[] = [];
    vi.mocked(connection).mockImplementationOnce(async () => {
      order.push("connection");
    });
    await serviceRoute(async () => {
      order.push("handler");
      return Response.json({ ok: true });
    })(new Request(URL_BASE));
    expect(order).toEqual(["connection", "handler"]);
  });

  it("a write from another origin is not refused", async () => {
    const res = await serviceRoute(async () => Response.json({ ok: true }))(
      new Request(URL_BASE, {
        method: "POST",
        headers: { Origin: "https://elsewhere.example" },
      }),
    );
    expect(res.status).toBe(200);
  });

  it("notFound(): 404 not_found, Cet élément n’existe plus", async () => {
    const res = await serviceRoute(async () => {
      throw notFound();
    })(new Request(URL_BASE));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      error: { code: "not_found", message: "Cet élément n’existe plus" },
    });
  });

  it("conflict(message): 409 conflict; invalid(message): 400 invalid", async () => {
    const c = await serviceRoute(async () => {
      throw conflict("Ce groupe a encore des lignes");
    })(new Request(URL_BASE));
    expect(c.status).toBe(409);
    expect(await c.json()).toEqual({
      error: { code: "conflict", message: "Ce groupe a encore des lignes" },
    });
    const i = await serviceRoute(async () => {
      throw invalid("Choisis la poche");
    })(new Request(URL_BASE));
    expect(i.status).toBe(400);
    expect((await i.json()).error).toEqual({
      code: "invalid",
      message: "Choisis la poche",
    });
  });

  it("a plain Error answers the generic 500, its message not logged", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const route = serviceRoute(async () => {
      throw new Error("boom 12,34 €");
    });
    const res = await route(new Request(URL_BASE));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      error: { code: "server", message: ERROR_MESSAGES.server },
    });
    expect(logged).toHaveBeenCalledOnce();
    expect(String(logged.mock.calls[0]?.[0])).toMatch(
      /^\[api\] unexpected Error/,
    );
    expect(String(logged.mock.calls[0]?.[0])).not.toContain("boom");
    logged.mockRestore();
  });

  it("Next's own control-flow errors are rethrown", async () => {
    const { notFound: nextNotFound } = await import("next/navigation");
    const route = serviceRoute(async () => nextNotFound());
    await expect(route(new Request(URL_BASE))).rejects.toThrow();
  });

  it("no answer is stored by a cache, unless the route says otherwise", async () => {
    const plain = serviceRoute(() => Response.json({ ok: true }));
    const refused = serviceRoute(() => {
      throw notFound();
    });
    const own = serviceRoute(
      () => new Response("x", { headers: { "Cache-Control": "max-age=60" } }),
    );
    const cache = async (route: (r: Request) => Promise<Response>) =>
      (await route(new Request(URL_BASE))).headers.get("Cache-Control");
    expect(await cache(plain)).toBe("no-store");
    expect(await cache(refused)).toBe("no-store");
    expect(await cache(own)).toBe("max-age=60");
  });

  it("a body over 1 MB gets 413 too_large, the handler not run", async () => {
    const handler = vi.fn(() => Response.json({ ok: true }));
    const route = serviceRoute(handler);
    const post = (bytes: number) =>
      route(new Request(URL_BASE, { method: "POST", body: "x".repeat(bytes) }));
    const res = await post(REQUEST_BODY_MAX_BYTES + 1);
    expect(res.status).toBe(413);
    expect(handler).not.toHaveBeenCalled();
    expect((await post(REQUEST_BODY_MAX_BYTES)).status).toBe(200);
  });

  it("passes the route context through", async () => {
    const route = serviceRoute(
      async (_request, ctx: { params: Promise<{ id: string }> }) =>
        Response.json(await ctx.params),
    );
    const res = await route(new Request(URL_BASE), {
      params: Promise.resolve({ id: "x" }),
    });
    expect(await res.json()).toEqual({ id: "x" });
  });
});

describe("json", () => {
  it("answers the data parsed through the response schema, with a status", async () => {
    const res = json({ archived: "true" }, linesListQuerySchema, 201);
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ archived: true });
  });

  it("data that doesn't match the response schema throws (a server bug, not a 400)", () => {
    expect(() =>
      json({ archived: "nope" } as never, linesListQuerySchema),
    ).toThrow();
  });
});
