// GET /api/auth/session: who is signed in, on which client, until when, and
// the device this session registered (null before `POST devices`).
import { schema, sql } from "@pocket/db";
import { type SessionResponse, sessionResponseSchema } from "@pocket/shared";
import { readToken, unauthorized, withViewer } from "@/server/auth/request";
import { readSession } from "@/server/auth/sessions";
import { publicUser } from "@/server/auth/sign-in";
import { getDb } from "@/server/db";
import { sessionPool } from "@/server/pools";

export const GET = withViewer(async (request, viewer) => {
  const db = sessionPool(getDb());
  const token = readToken(request);
  const current = token ? await readSession(db, token) : null;
  const [user] = await db
    .select()
    .from(schema.users)
    .where(sql`${schema.users.id} = ${viewer.userId}`);
  if (!current || !user) return unauthorized();
  const body: SessionResponse = sessionResponseSchema.parse({
    client: current.client,
    expiresAt: current.expiresAt.toISOString(),
    user: publicUser(user),
    deviceId: viewer.deviceId,
  });
  return Response.json(body);
});
