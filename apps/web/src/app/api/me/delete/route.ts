// POST /api/me/delete (_Supprimer mon compte_): marks the deletion, signs
// every device out and clears the cookie. The data goes 30 days later
// (`purgeDeletedUsers`); signing back in before then cancels it.
import { schema, sql } from "@pocket/db";
import { clearedSessionCookie, withViewer } from "@/server/auth/request";
import { deleteUserSessions } from "@/server/auth/sessions";
import { getDb } from "@/server/db";

export const POST = withViewer(async (_request, viewer) => {
  const db = getDb();
  await db
    .update(schema.users)
    .set({ deletionRequestedAt: new Date() })
    .where(sql`${schema.users.id} = ${viewer.userId}`);
  await deleteUserSessions(db, viewer.userId);
  return Response.json(
    { ok: true as const },
    { headers: { "Set-Cookie": clearedSessionCookie() } },
  );
});
