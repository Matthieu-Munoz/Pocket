import {
  clearedSessionCookie,
  readToken,
  unauthorized,
} from "@/server/auth/request";
import { deleteSession, readSession } from "@/server/auth/sessions";
import { getDb } from "@/server/db";

export async function POST(request: Request) {
  // The cookie is cleared either way, so a dead session can't linger in the browser.
  const headers = { "Set-Cookie": clearedSessionCookie() };
  const token = readToken(request);
  const db = getDb();
  if (!token || !(await readSession(db, token))) return unauthorized(headers);

  await deleteSession(db, token);
  return Response.json({ ok: true as const }, { headers });
}
