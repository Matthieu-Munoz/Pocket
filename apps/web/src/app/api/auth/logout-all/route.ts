// POST /api/auth/logout-all (_Se déconnecter partout_): deletes every session
// of the user, this one included, and clears the cookie.
import { clearedSessionCookie, withViewer } from "@/server/auth/request";
import { deleteUserSessions } from "@/server/auth/sessions";
import { getDb } from "@/server/db";

export const POST = withViewer(async (_request, viewer) => {
  await deleteUserSessions(getDb(), viewer.userId);
  return Response.json(
    { ok: true as const },
    { headers: { "Set-Cookie": clearedSessionCookie() } },
  );
});
