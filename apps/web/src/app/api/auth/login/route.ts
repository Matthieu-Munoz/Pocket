import {
  ERROR_MESSAGES,
  type LoginResponse,
  loginRequestSchema,
  rateLimitedMessage,
} from "@pocket/shared";
import { verifyPassword } from "@/server/auth/password";
import {
  checkLoginRate,
  recordLoginAttempt,
  serializeLogins,
} from "@/server/auth/rate-limit";
import { apiError, sessionCookie } from "@/server/auth/request";
import { createSession } from "@/server/auth/sessions";
import { getDb } from "@/server/db";
import { env } from "@/server/env";

export async function POST(request: Request) {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    json = undefined;
  }
  const parsed = loginRequestSchema.safeParse(json);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "Invalid request";
    return apiError(400, "invalid", message);
  }
  const { password, client } = parsed.data;

  let passwordHash: string;
  try {
    passwordHash = env.POCKET_PASSWORD_HASH;
  } catch (error) {
    console.error(error, "(run pnpm auth:set-password)");
    return apiError(500, "server", ERROR_MESSAGES.server);
  }

  const db = getDb();
  return serializeLogins(async () => {
    const now = new Date();
    const rate = await checkLoginRate(db, now);
    if (!rate.ok) {
      return apiError(
        429,
        "rate_limited",
        rateLimitedMessage(rate.retryAfterSeconds),
        { "Retry-After": String(rate.retryAfterSeconds) },
      );
    }

    const ok = await verifyPassword(password, passwordHash);
    await recordLoginAttempt(db, ok, now);
    if (!ok) {
      return apiError(401, "bad_password", ERROR_MESSAGES.bad_password);
    }

    const { token, expiresAt } = await createSession(db, client, now);
    if (client === "mobile") {
      const body: LoginResponse = {
        client,
        token,
        expiresAt: expiresAt.toISOString(),
      };
      return Response.json(body);
    }
    const body: LoginResponse = { client, expiresAt: expiresAt.toISOString() };
    return Response.json(body, {
      headers: { "Set-Cookie": sessionCookie(token) },
    });
  });
}
