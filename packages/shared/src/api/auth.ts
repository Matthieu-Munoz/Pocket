// POST auth/login, POST auth/logout, GET auth/session (roadmap §2.4;
// docs/design/patterns.md#authentication).
import { z } from "zod";
import { timestampSchema } from "../domain/common";

export const SESSION_COOKIE = "pocket_session";

export const SESSION_CLIENTS = ["web", "mobile"] as const;
export const sessionClientSchema = z.enum(SESSION_CLIENTS);
export type SessionClient = z.infer<typeof sessionClientSchema>;

export const loginRequestSchema = z.object({
  password: z.string().min(1, { message: "Indique ton mot de passe" }),
  client: sessionClientSchema,
});
export type LoginRequest = z.infer<typeof loginRequestSchema>;

/** Web gets the `pocket_session` cookie and no token; mobile gets the token to keep in secure storage. */
export const loginResponseSchema = z.object({
  client: sessionClientSchema,
  token: z.string().min(1).optional(),
  expiresAt: timestampSchema,
});
export type LoginResponse = z.infer<typeof loginResponseSchema>;

export const sessionResponseSchema = z.object({
  client: sessionClientSchema,
  expiresAt: timestampSchema,
});
export type SessionResponse = z.infer<typeof sessionResponseSchema>;
