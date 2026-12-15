import { createHmac, randomBytes } from "node:crypto";
import { createRemoteJWKSet, type JWTVerifyGetKey, jwtVerify } from "jose";
import postgres from "postgres";
import { z } from "zod";

export class Rejected extends Error {
  status: number;
  constructor(status = 403) {
    super("Action refusée");
    this.status = status;
  }
}
export const configSchema = z.object({
  ADMIN_ORIGIN: z.literal("https://admin.pocket-app.fr"),
  WEBAUTHN_RP_ID: z.literal("admin.pocket-app.fr"),
  ADMIN_OWNER_EMAIL: z.email().toLowerCase(),
  ADMIN_DATABASE_URL: z.url().regex(/^postgres(ql)?:/),
  ADMIN_SESSION_SECRET: z.string().min(32),
  CF_ACCESS_TEAM_DOMAIN: z
    .string()
    .regex(/^[a-z0-9-]+\.cloudflareaccess\.com$/),
  CF_ACCESS_AUD: z.string().regex(/^[a-f0-9]{64}$/),
});
export type Config = z.infer<typeof configSchema>;
export type DB = ReturnType<typeof postgres>;
export type Tx = postgres.TransactionSql;
export const cookieName = "__Host-pocket-admin";
export const token = () => randomBytes(32).toString("base64url");
export const hash = (cfg: Config, value: string) =>
  createHmac("sha256", cfg.ADMIN_SESSION_SECRET).update(value).digest("hex");
let pool: DB | undefined;
export function database(cfg: Config) {
  pool ??= postgres(cfg.ADMIN_DATABASE_URL, {
    max: 5,
    connect_timeout: 4,
    idle_timeout: 20,
    onnotice: () => {},
  });
  return pool;
}
let keys: JWTVerifyGetKey | undefined;
export async function identity(
  headers: Headers,
  cfg: Config,
  verifyKey?: JWTVerifyGetKey,
) {
  const assertion = headers.get("cf-access-jwt-assertion");
  if (!assertion || headers.get("host") !== cfg.WEBAUTHN_RP_ID)
    throw new Rejected();
  const issuer = `https://${cfg.CF_ACCESS_TEAM_DOMAIN}`;
  keys ??= createRemoteJWKSet(new URL("/cdn-cgi/access/certs", issuer));
  const key = verifyKey ?? keys;
  const { payload } = await jwtVerify(assertion, key, {
    issuer,
    audience: cfg.CF_ACCESS_AUD,
    algorithms: ["RS256"],
    requiredClaims: ["exp", "sub", "email"],
  }).catch(() => {
    throw new Rejected();
  });
  if (
    !payload.sub ||
    typeof payload.email !== "string" ||
    payload.email.toLowerCase() !== cfg.ADMIN_OWNER_EMAIL
  )
    throw new Rejected();
  return payload.sub;
}
export async function session(db: DB, digest: string, subject: string) {
  const [row] =
    await db`update admin.sessions set seen_at=now() where digest=${digest} and subject=${subject}
 and created_at>now()-interval '8 hours' and seen_at>now()-interval '30 minutes' returning
 (extract(epoch from created_at + interval '8 hours' - now()) * 1000)::integer as remaining`;
  return Number(row?.remaining ?? 0);
}
