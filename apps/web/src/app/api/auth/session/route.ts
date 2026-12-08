import type { SessionResponse } from "@pocket/shared";
import { withSession } from "@/server/auth/request";

// Reading the request's headers keeps this handler out of build-time prerendering.
export const GET = withSession(async (_request, session) => {
  const body: SessionResponse = {
    client: session.client,
    expiresAt: session.expiresAt.toISOString(),
  };
  return Response.json(body);
});
