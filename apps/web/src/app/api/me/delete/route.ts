// POST /api/me/delete (_Supprimer mon compte_): marks the deletion, signs
// every device out and clears the cookie. The data goes 30 days later
// (`purgeDeletedUsers`); signing back in before then cancels it.
import { schema, sql } from "@pocket/db";
import { clearedSessionCookie } from "@/server/auth/request";
import { deleteUserSessions } from "@/server/auth/sessions";
import { getDb } from "@/server/db";
import { pocketRoute } from "@/server/relay/http";

export const POST = pocketRoute(async (_request, viewer) => {
  // If invalidation fails, the account must not enter the purge queue.
  await getDb().transaction(async (tx) => {
    await tx
      .update(schema.users)
      .set({ deletionRequestedAt: new Date() })
      .where(sql`${schema.users.id} = ${viewer.userId}`);
    await deleteUserSessions(tx, viewer.userId);
  });
  return Response.json(
    { ok: true as const },
    { headers: { "Set-Cookie": clearedSessionCookie() } },
  );
});
