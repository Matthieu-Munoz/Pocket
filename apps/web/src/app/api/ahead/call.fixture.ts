// Test helper for the Phase 5 read routes (ahead, reports): calls a route
// module's handler with a query string, as the clients do, and answers the
// status and the JSON body. Not a test file itself.
import { type ApiRouteName, apiRoutes } from "@pocket/shared";

type Handler = (
  request: Request,
  context: { params: Promise<Record<string, string>> },
) => Promise<Response>;

export function routeCaller<K extends ApiRouteName>(
  routes: Record<K, () => Promise<unknown>>,
) {
  return async (
    key: K,
    query: Record<string, string> = {},
  ): Promise<{ status: number; json: Record<string, unknown> }> => {
    const route = apiRoutes[key];
    const mod = (await routes[key]()) as Record<string, Handler | undefined>;
    const handler = mod[route.method];
    if (!handler) throw new Error(`${key}: no ${route.method}`);
    const search = new URLSearchParams(query).toString();
    const url = `http://localhost:3000${route.path}${search ? `?${search}` : ""}`;
    const res = await handler(new Request(url, { method: route.method }), {
      params: Promise.resolve({}),
    });
    return { status: res.status, json: await res.json() };
  };
}
