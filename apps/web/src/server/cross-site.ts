import "server-only";
import { forbidden } from "@/server/auth/request";

/**
 * Whether another site started this request, a link or a window included
 * (`Sec-Fetch-Site`, which a page can't set). Without the header (the phone,
 * an old browser) it isn't known, and the request goes on.
 */
export function isCrossSite(request: Request): boolean {
  return (
    request.headers.get("sec-fetch-site")?.trim().toLowerCase() === "cross-site"
  );
}

/**
 * A download that depends on the session, for the app's own pages: from
 * another site it answers the same 403 to everyone, before the session is
 * read.
 */
export function ownSiteOnly(
  handler: (request: Request) => Promise<Response>,
): (request: Request) => Promise<Response> {
  return async (request) => {
    if (!isCrossSite(request)) return handler(request);
    const response = forbidden();
    response.headers.set("Cache-Control", "no-store");
    return response;
  };
}
