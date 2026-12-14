// Google sign-in and sessions (the Google accounts plan's Task O2, kept by
// the local-first design §5.4): POST auth/google/token (Android and web), POST
// auth/dev (never in production), GET auth/session, POST auth/logout and
// auth/logout-all. `GET auth/google/start` and `/callback` are redirects,
// not in `apiRoutes`.
import { z } from "zod";
import { timestampSchema } from "../domain/common";
// Installs the French default message (only a broken client fails these).
import "../domain/messages";
import { idSchema } from "../domain/primitives";

/** The web's session cookie (`HttpOnly; Secure; SameSite=Lax; Path=/`). */
export const SESSION_COOKIE = "pocket_session";

/** Web sessions last 30 days, mobile ones 365, both sliding. */
export const SESSION_CLIENTS = ["web", "mobile"] as const;
export const sessionClientSchema = z.enum(SESSION_CLIENTS);
export type SessionClient = z.infer<typeof sessionClientSchema>;

/** Who vouched for an identity: Google, or the dev sign-in (never in production). */
export const IDENTITY_PROVIDERS = ["google", "dev"] as const;
export type IdentityProvider = (typeof IDENTITY_PROVIDERS)[number];

/** A Pocket's members: only its owner for now. */
export const MEMBER_ROLES = ["owner"] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];

/**
 * The signed-in person, refreshed from Google at each sign-in. `id` lets a
 * device tie its local data to one user (accounts plan, Task M3).
 */
export const userSchema = z.object({
  id: idSchema,
  name: z.string(),
  email: z.email(),
  pictureUrl: z.url().nullable(),
});
export type User = z.infer<typeof userSchema>;

/**
 * The ID token Google gave the app, with the nonce it asked for: Credential
 * Manager on Android (`client: "mobile"`), Google Identity Services on the
 * web (`client: "web"`, local-first plan wave K: no code exchange).
 */
export const googleTokenRequestSchema = z.object({
  idToken: z.string().min(1),
  nonce: z.string().min(16),
  client: sessionClientSchema,
});
export type GoogleTokenRequest = z.infer<typeof googleTokenRequestSchema>;

/** `POCKET_DEV_SIGN_IN` only: a fake Google identity `dev:<email>`. */
export const devSignInRequestSchema = z.object({
  email: z.email(),
  client: sessionClientSchema,
});
export type DevSignInRequest = z.infer<typeof devSignInRequestSchema>;

/**
 * Web gets the `pocket_session` cookie and no token; mobile gets the token to
 * keep in secure storage. `deletionCancelled`: this sign-in cancelled a
 * pending account deletion (_Ta demande de suppression est annulée._).
 */
export const signInResponseSchema = z.object({
  client: sessionClientSchema,
  token: z.string().min(1).optional(),
  expiresAt: timestampSchema,
  user: userSchema,
  deletionCancelled: z.boolean(),
});
export type SignInResponse = z.infer<typeof signInResponseSchema>;

/** `GET auth/session`. `deviceId`: the device this session registered, if any. */
export const sessionResponseSchema = z.object({
  client: sessionClientSchema,
  expiresAt: timestampSchema,
  user: userSchema,
  deviceId: idSchema.nullable(),
});
export type SessionResponse = z.infer<typeof sessionResponseSchema>;
