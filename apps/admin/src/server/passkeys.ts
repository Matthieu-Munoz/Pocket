import { createHash } from "node:crypto";
import {
  type AuthenticationResponseJSON,
  generateAuthenticationOptions,
  generateRegistrationOptions,
  type RegistrationResponseJSON,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { z } from "zod";
import type { Command } from "../commands";
import { type Config, type DB, hash, Rejected, type Tx, token } from "./access";
import { perform } from "./commands";

type Context = {
  db: DB;
  cfg: Config;
  subject: string;
  digest: string;
  active: boolean;
};
const proofSchema = z.object({
  id: z.uuid(),
  response: z.object({ id: z.string().min(1).max(2048) }).passthrough(),
});
function binding(ctx: Context, purpose: string) {
  return hash(
    ctx.cfg,
    JSON.stringify([
      ctx.subject,
      purpose === "login" || purpose === "enroll" ? "" : ctx.digest,
      purpose,
    ]),
  );
}
async function issue(tx: Tx, ctx: Context, purpose: string, register = false) {
  const ids = await tx<{ id: string }[]>`select id from admin.credentials`;
  const options = register
    ? await generateRegistrationOptions({
        rpName: "Pocket Admin",
        rpID: ctx.cfg.WEBAUTHN_RP_ID,
        userName: ctx.cfg.ADMIN_OWNER_EMAIL,
        userID: new Uint8Array(
          createHash("sha256").update(ctx.subject).digest(),
        ),
        authenticatorSelection: {
          residentKey: "required",
          userVerification: "required",
        },
        excludeCredentials: ids.map(({ id }) => ({ id })),
      })
    : await generateAuthenticationOptions({
        rpID: ctx.cfg.WEBAUTHN_RP_ID,
        userVerification: "required",
        allowCredentials: ids.map(({ id }) => ({ id })),
      });
  const [row] =
    await tx`insert into admin.challenges(challenge,binding,purpose) values(${options.challenge},${binding(ctx, purpose)},${purpose}) returning id`;
  return { id: row.id as string, options };
}
const purposeOf = (ctx: Context, c: Command) =>
  `confirm:${hash(ctx.cfg, JSON.stringify(c))}`;
export async function begin(ctx: Context, command?: Command, code?: string) {
  return ctx.db.begin(async (tx) => {
    if (command) {
      if (!ctx.active) throw new Rejected(401);
      return issue(tx, ctx, purposeOf(ctx, command));
    }
    if (code) {
      const [permit] =
        await tx`delete from admin.enrollment where digest=${createHash("sha256").update(code).digest("hex")} and expires_at>now()
 and not exists(select 1 from admin.credentials) returning singleton`;
      if (!permit) throw new Rejected();
      return issue(tx, ctx, "enroll", true);
    }
    return issue(tx, ctx, "login");
  });
}

export async function finish(
  ctx: Context,
  proof: unknown,
  operation: "login" | "enroll" | "extra" | Command,
) {
  const { cfg, db, subject } = ctx;
  const purpose =
    typeof operation === "string" ? operation : purposeOf(ctx, operation);
  if (purpose !== "login" && purpose !== "enroll" && !ctx.active)
    throw new Rejected(401);
  const { id, response } = proofSchema.parse(proof);
  const [row] =
    await db`delete from admin.challenges where id=${id} and binding=${binding(ctx, purpose)} and purpose=${purpose} and expires_at>now() returning challenge`;
  if (!row) throw new Rejected();
  const common = {
    expectedChallenge: row.challenge as string,
    expectedOrigin: cfg.ADMIN_ORIGIN,
    expectedRPID: cfg.WEBAUTHN_RP_ID,
    requireUserVerification: true,
  };
  return db.begin(async (tx) => {
    if (purpose !== "login" && purpose !== "enroll") {
      const [active] =
        await tx`select 1 from admin.sessions where digest=${ctx.digest} and subject=${subject} and created_at>now()-interval '8 hours' and seen_at>now()-interval '30 minutes' for update`;
      if (!active) throw new Rejected(401);
    }
    if (operation === "enroll" || operation === "extra") {
      await tx`select pg_advisory_xact_lock(hashtextextended('pocket/admin-keys',0))`;
      const ids = await tx`select id from admin.credentials`;
      if ((operation === "enroll") !== !ids.length) throw new Rejected(409);
      const result = await verifyRegistrationResponse({
        ...common,
        response: response as unknown as RegistrationResponseJSON,
      }).catch(() => {
        throw new Rejected();
      });
      if (!result.verified) throw new Rejected();
      const { credential } = result.registrationInfo;
      await tx`insert into admin.credentials(id,key_bytes,counter) values(${credential.id},${Buffer.from(credential.publicKey)},${credential.counter})`;
      await tx`delete from admin.enrollment`;
    } else {
      const [key] =
        await tx`select * from admin.credentials where id=${response.id} for update`;
      if (!key) throw new Rejected();
      const result = await verifyAuthenticationResponse({
        ...common,
        response: response as unknown as AuthenticationResponseJSON,
        credential: {
          id: key.id,
          publicKey: new Uint8Array(key.key_bytes),
          counter: Number(key.counter),
        },
      }).catch(() => {
        throw new Rejected();
      });
      if (!result.verified) throw new Rejected();
      await tx`update admin.credentials set counter=${result.authenticationInfo.newCounter} where id=${key.id}`;
    }
    const actor = hash(cfg, subject);
    if (typeof operation !== "string") {
      await perform(tx, actor, operation);
      return operation.type === "add_key"
        ? { extra: await issue(tx, ctx, "extra", true) }
        : { ok: true };
    }
    await tx`insert into admin.audit(actor,action) values(${actor},${operation})`;
    if (operation === "extra") return { ok: true };
    // This browser's previous session ends with the new one.
    await tx`delete from admin.sessions where digest=${ctx.digest} and subject=${subject}`;
    const secret = token();
    await tx`insert into admin.sessions(digest,subject) values(${hash(cfg, secret)},${subject})`;
    return { secret };
  });
}
