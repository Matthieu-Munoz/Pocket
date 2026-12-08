import type { SessionResponse } from "@pocket/shared";
import { requireSession } from "@/server/auth/request";

// Reading the request's headers keeps this handler out of build-time prerendering.
export async function GET(request: Request) {
  const session = await requireSession(request).catch((error: unknown) => {
    if (error instanceof Response) return error;
    throw error; // includes Next's prerender bail-out
  });
  if (session instanceof Response) return session;

  const body: SessionResponse = {
    client: session.client,
    expiresAt: session.expiresAt.toISOString(),
  };
  return Response.json(body);
}
