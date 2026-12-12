// POST /api/auth/logout: deletes this session. Not behind withViewer, so a
// session whose device was revoked can still sign out; the cookie is cleared
// either way, so a dead session can't linger in the browser.
import { connection } from "next/server";
import {
  clearedSessionCookie,
  forbidden,
  isCrossOriginCookieWrite,
  readToken,
  unauthorized,
} from "@/server/auth/request";
import { deleteSession, readSession } from "@/server/auth/sessions";
import { getDb } from "@/server/db";

export async function POST(request: Request) {
  if (isCrossOriginCookieWrite(request)) return forbidden();
  await connection();
  const headers = { "Set-Cookie": clearedSessionCookie() };
  const token = readToken(request);
  const db = getDb();
  if (!token || !(await readSession(db, token))) return unauthorized(headers);

  await deleteSession(db, token);
  return Response.json({ ok: true as const }, { headers });
}
